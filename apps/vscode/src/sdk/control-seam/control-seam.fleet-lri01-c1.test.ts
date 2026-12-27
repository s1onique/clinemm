/**
 * ACT-CLINEMM-LRI-01-C1-BOUNDARY-HARDENING-AND-EXECUTABLE-QUALIFICATION-CLOSURE-01
 *
 * BOUNDED HARDENING witnesses for the defects reproduced at ENTRY (B1–B5).
 * REAL_FS — real private /tmp roots + real production registry/enrollment/
 * endpoint functions. SYNTHETIC_REAL — descriptors/fixtures written by hand.
 * No real home, credentials or user configuration are touched.
 */

import { chmodSync, mkdirSync, mkdtempSync, readdirSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import type { ControlSeamAuthority } from "./control-seam-authority"
import { type ControlSeamFleetEndpointHandle, startControlSeamFleetEndpoint } from "./control-seam-fleet-endpoint"
import { readControlSeamFleetEnrollmentRecord } from "./control-seam-fleet-enrollment"
import {
	controlSeamFleetIncarnationDirName,
	ensureControlSeamFleetRoot,
	resolveControlSeamFleetEnrollmentPath,
	resolveControlSeamFleetInstanceDir,
	verifyControlSeamFleetRoot,
} from "./control-seam-fleet-paths"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	findControlSeamFleetRegistration,
	listControlSeamFleetRegistrations,
	publishControlSeamFleetDescriptor,
	scanControlSeamFleetRegistrations,
} from "./control-seam-fleet-registry"

const handles: ControlSeamFleetEndpointHandle[] = []
afterEach(async () => {
	for (const handle of handles.splice(0)) {
		await handle.dispose()
	}
})

function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1t-${tag}-`))
	ensureControlSeamFleetRoot(root)
	return root
}

function descriptorFor(instanceId: string): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		extensionVersion: "9.9.9",
		platform: process.platform,
		protocolVersion: 2,
		domains: ["run"],
	}
}

function makeAuthority(): ControlSeamAuthority {
	return {
		readActiveSessionId: () => "sess-c1",
		readActiveTaskId: () => "task-c1",
		readIsRunning: () => true,
		readQueuedPromptCount: () => 0,
		readRuntimeSnapshot: () => ({ status: "running", runId: "run-c1" }),
		readPublishedTaskState: () => undefined,
		readCurrentEpoch: () => 3,
		readCurrentTurnPhase: () => "streaming",
		readModelProfiles: () => [],
		readModelIdentity: () => ({ effectiveModelId: "model-c1" }),
		readWorkspaceRoot: async () => "/tmp/lri01-workspace",
		startAct: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		sendFeedback: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
		cancelRun: async () => ({ outcome: "rejected" as const, reason: "fixture-read-only" }),
	}
}

describe("ACT-CLINEMM-LRI-01-C1 (B1) discovery totality and conservative failure isolation", () => {
	it("one JSON-null descriptor no longer aborts a healthy sibling, and invents no identity", () => {
		const root = makeRoot("b1-null")
		const healthy = "healthy-instance-1"
		const goodDir = resolveControlSeamFleetInstanceDir(root, healthy)
		mkdirSync(goodDir, { recursive: true, mode: 0o700 })
		publishControlSeamFleetDescriptor(root, descriptorFor(healthy) as never)
		const badDir = resolveControlSeamFleetInstanceDir(root, "null-instance-2")
		mkdirSync(badDir, { recursive: true, mode: 0o700 })
		writeFileSync(join(badDir, "descriptor.json"), "null\n", { mode: 0o600 })

		const regs = listControlSeamFleetRegistrations(root)
		expect(regs.some((r) => r.instanceId === healthy && r.status === "advertised")).toBe(true)
		const nullRecord = regs.find((r) => r.dirName === badDir.slice(root.length + 1))
		expect(nullRecord?.status).toBe("malformed")
		// no invented id from the directory name
		expect(nullRecord?.instanceId).toBeUndefined()
	})

	it("a matrix of representative invalid shapes never aborts healthy discovery", () => {
		const root = makeRoot("b1-matrix")
		const healthy = "healthy-sibling"
		const goodDir = resolveControlSeamFleetInstanceDir(root, healthy)
		mkdirSync(goodDir, { recursive: true, mode: 0o700 })
		publishControlSeamFleetDescriptor(root, descriptorFor(healthy) as never)
		const bad: [string, string][] = [
			["prim-num", "5\n"],
			["prim-str", '"hello"\n'],
			["array", "[1,2,3]\n"],
			["bad-json", "{ not json\n"],
			["bad-keys", `${JSON.stringify({ ...descriptorFor("bad-keys"), rogue: true })}\n`],
			["bad-version", `${JSON.stringify({ ...descriptorFor("bad-version"), v: 99 })}\n`],
			["bad-id", `${JSON.stringify({ ...descriptorFor("bad-id"), instanceId: "has space" })}\n`],
		]
		for (const [tag, payload] of bad) {
			const dir = resolveControlSeamFleetInstanceDir(root, tag)
			mkdirSync(dir, { recursive: true, mode: 0o700 })
			writeFileSync(join(dir, "descriptor.json"), payload, { mode: 0o600 })
		}
		const regs = listControlSeamFleetRegistrations(root)
		expect(regs.some((r) => r.instanceId === healthy && r.status === "advertised")).toBe(true)
		expect(regs.filter((r) => r.status === "malformed").length).toBeGreaterThanOrEqual(6)
		// a targeted read of the healthy id still resolves directly
		expect(findControlSeamFleetRegistration(root, healthy)?.status).toBe("advertised")
	})

	it("an absent root is unavailable, not an empty fleet, and is never created", () => {
		const base = mkdtempSync(join("/tmp", "lri01c1t-absent-"))
		const absent = join(base, "not-created")
		const scan = scanControlSeamFleetRegistrations(absent)
		expect(scan.status).toBe("unavailable")
		expect(readdirSync(base)).not.toContain("not-created")
	})
})

describe("ACT-CLINEMM-LRI-01-C1 (B2) private boundary and read bounds", () => {
	it("rejects a symlinked incarnation directory that points outside the root", () => {
		const root = makeRoot("b2-symlink")
		const escapeId = "escape-instance"
		const outside = mkdtempSync(join("/tmp", "lri01c1t-outside-"))
		mkdirSync(outside, { recursive: true, mode: 0o700 })
		writeFileSync(join(outside, "descriptor.json"), `${JSON.stringify(descriptorFor(escapeId))}\n`, { mode: 0o600 })
		symlinkSync(outside, join(root, controlSeamFleetIncarnationDirName(escapeId)))
		const regs = listControlSeamFleetRegistrations(root)
		expect(regs.every((r) => r.status !== "advertised")).toBe(true)
		expect(regs.some((r) => r.status === "malformed")).toBe(true)
	})

	it("rejects unsafe incarnation directory mode 0755 and a symlinked descriptor leaf", () => {
		const root = makeRoot("b2-modes")
		const looseId = "loose-dir"
		const looseDir = resolveControlSeamFleetInstanceDir(root, looseId)
		mkdirSync(looseDir, { recursive: true, mode: 0o700 })
		chmodSync(looseDir, 0o755)
		writeFileSync(join(looseDir, "descriptor.json"), `${JSON.stringify(descriptorFor(looseId))}\n`, { mode: 0o600 })
		expect(findControlSeamFleetRegistration(root, looseId)?.status).toBe("malformed")

		const linkId = "desc-link"
		const linkDir = resolveControlSeamFleetInstanceDir(root, linkId)
		mkdirSync(linkDir, { recursive: true, mode: 0o700 })
		const outsideFile = join(root, "outside-desc.json")
		writeFileSync(outsideFile, `${JSON.stringify(descriptorFor(linkId))}\n`, { mode: 0o600 })
		symlinkSync(outsideFile, join(linkDir, "descriptor.json"))
		expect(findControlSeamFleetRegistration(root, linkId)?.status).toBe("malformed")
	})

	it("rejects an enrollment record with mode 0644 (fail closed)", () => {
		const root = makeRoot("b2-enroll")
		const ep = resolveControlSeamFleetEnrollmentPath(root)
		writeFileSync(ep, `${JSON.stringify({ v: 1, enrolled: true })}\n`, { mode: 0o644 })
		chmodSync(ep, 0o644)
		expect(readControlSeamFleetEnrollmentRecord(root)).toBeUndefined()
		chmodSync(ep, 0o600)
		expect(readControlSeamFleetEnrollmentRecord(root)).toEqual({ v: 1, enrolled: true })
	})

	it("bounds an oversize descriptor read and classifies it malformed without inventing an id", () => {
		const root = makeRoot("b2-oversize")
		const id = "oversize-inst"
		const dir = resolveControlSeamFleetInstanceDir(root, id)
		mkdirSync(dir, { recursive: true, mode: 0o700 })
		writeFileSync(join(dir, "descriptor.json"), `{"pad":"${"x".repeat(9000)}"}\n`, { mode: 0o600 })
		const record = findControlSeamFleetRegistration(root, id)
		expect(record?.status).toBe("malformed")
		expect(record?.reason).toBe("too-large")
	})

	it("verifyControlSeamFleetRoot refuse-checks without creating or chmod-ing", () => {
		const base = mkdtempSync(join("/tmp", "lri01c1t-verify-"))
		const absent = join(base, "absent-root")
		expect(() => verifyControlSeamFleetRoot(absent)).toThrow()
		expect(readdirSync(base)).not.toContain("absent-root")
		chmodSync(base, 0o755)
		expect(() => verifyControlSeamFleetRoot(base)).toThrow()
	})
})

describe("ACT-CLINEMM-LRI-01-C1 (B4/B5) failure-safe publication and navigation label", () => {
	it("B4: a post-listen publication failure rolls back the live listener (no orphan, no socket)", async () => {
		const root = makeRoot("b4-rollback")
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority(),
			// An over-long extensionVersion makes the descriptor invalid AFTER listen().
			extensionVersion: "x".repeat(65),
			platform: process.platform,
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeUndefined()
		expect(listControlSeamFleetRegistrations(root).every((r) => r.status !== "advertised")).toBe(true)
		expect(readdirSync(root).filter((name) => name.startsWith("x-"))).toHaveLength(0)
	})

	it("B5: a label flows producer -> descriptor -> registration (sanitized, non-authoritative)", async () => {
		const root = makeRoot("b5-label")
		writeFileSync(resolveControlSeamFleetEnrollmentPath(root), `${JSON.stringify({ v: 1, enrolled: true })}\n`, {
			mode: 0o600,
		})
		const handle = await startControlSeamFleetEndpoint({
			authority: makeAuthority(),
			extensionVersion: "9.9.9-c1",
			platform: process.platform,
			label: "my-workspace",
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		expect(handle).toBeDefined()
		if (!handle) {
			return
		}
		handles.push(handle)
		expect(handle.descriptor.label).toBe("my-workspace")
		const record = findControlSeamFleetRegistration(root, handle.instanceId)
		expect(record?.status).toBe("advertised")
		expect(record?.descriptor?.label).toBe("my-workspace")
		const second = await startControlSeamFleetEndpoint({
			authority: makeAuthority(),
			extensionVersion: "9.9.9-c1",
			platform: process.platform,
			label: "my-workspace",
			root,
			forceActivation: { enabled: true, source: "dogfood-default", root },
		})
		if (second) {
			handles.push(second)
			expect(second.instanceId).not.toBe(handle.instanceId)
			expect(second.descriptor.label).toBe("my-workspace")
		}
	})
})
