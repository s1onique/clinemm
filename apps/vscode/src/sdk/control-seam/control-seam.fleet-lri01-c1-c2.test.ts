/**
 * ACT-CLINEMM-LRI-01-C1-C2-OWNERSHIP-BOUNDARY-AND-RESIDUAL-EXECUTABLE-CLOSURE-01
 *
 * O1 — the CLEANUP OWNERSHIP BOUNDARY of the fleet discovery namespace.
 *
 * A derived incarnation path is NOT by itself a safe directory boundary: the
 * incarnation directory is reached by TRAVERSING its containing directory, so
 * a symlink at the derived path redirects the leaf operation into a foreign
 * tree. The leaf read is no-follow, but the containing directory was not
 * revalidated at the cleanup/use boundary, so a cleanup of "our" record could
 * delete SOMEBODY ELSE's file.
 *
 * REAL_FS          — real symbol links, real mode bits, real derived
 *                    incarnation directory names, disposable private roots.
 * REAL_PRODUCTION_SEAM — `withdrawControlSeamFleetDescriptor`,
 *                    `removeControlSeamFleetInstanceDir`,
 *                    `pruneControlSeamFleetInstanceDir` and
 *                    `readControlSeamFleetPrivateFile` are the production
 *                    functions, called directly.
 * SYNTHETIC_REAL   — the descriptors and owner records are hand-written
 *                    fixtures. No real fleet root, no real credential and no
 *                    user configuration is touched.
 */

import { chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"

import {
	ensureControlSeamFleetRoot,
	readControlSeamFleetPrivateFile,
	resolveControlSeamFleetDescriptorPath,
	resolveControlSeamFleetInstanceDir,
} from "./control-seam-fleet-paths"
import {
	CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
	pruneControlSeamFleetInstanceDir,
	removeControlSeamFleetInstanceDir,
	withdrawControlSeamFleetDescriptor,
} from "./control-seam-fleet-registry"

const disposable: string[] = []
afterEach(() => {
	for (const path of disposable.splice(0)) {
		try {
			rmSync(path, { recursive: true, force: true })
		} catch {
			// A leftover disposable directory is inert.
		}
	}
})

/** A disposable, private, owned fleet root (0700, this uid) under /tmp. */
function makeRoot(tag: string): string {
	const root = mkdtempSync(join("/tmp", `lri01c1c2-${tag}-`))
	disposable.push(root)
	ensureControlSeamFleetRoot(root)
	return root
}

/** A disposable EXTERNAL private directory (the "foreign" tree). */
function makeExternal(tag: string): string {
	const dir = mkdtempSync(join("/tmp", `lri01c1c2-${tag}-ext-`))
	disposable.push(dir)
	chmodSync(dir, 0o700)
	return dir
}

/** Create the derived incarnation directory of `instanceId` (0700). */
function makeInstanceDir(root: string, instanceId: string): string {
	const dir = resolveControlSeamFleetInstanceDir(root, instanceId)
	mkdirSync(dir, { recursive: true, mode: 0o700 })
	chmodSync(dir, 0o700)
	return dir
}

function descriptorFor(instanceId: string): Record<string, unknown> {
	return {
		v: CONTROL_SEAM_FLEET_DESCRIPTOR_VERSION,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		extensionVersion: "9.9.9-c1c2",
		platform: process.platform,
		protocolVersion: 2,
		domains: ["run"],
	}
}

function ownerRecordFor(instanceId: string): string {
	return `${JSON.stringify({
		v: 1,
		instanceId,
		pid: process.pid,
		startedAt: Date.now(),
		tokenFingerprint: "0".repeat(64),
	})}\n`
}

describe("ACT-CLINEMM-LRI-01-C1-C2 (O1) a derived path is not a directory boundary", () => {
	it("refuses to withdraw through a SYMLINKED incarnation directory and leaves the external record byte-identical", () => {
		const root = makeRoot("o1-symlink-dir")
		const instanceId = "o1-symlinked-incarnation"
		const external = makeExternal("o1-symlink-dir")
		const externalRecord = join(external, "descriptor.json")
		writeFileSync(externalRecord, `${JSON.stringify(descriptorFor(instanceId), null, 2)}\n`, { mode: 0o600 })
		const before = readFileSync(externalRecord)

		// The derived incarnation directory is a SYMLINK to the external tree.
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(external, derivedDir)

		const reported = withdrawControlSeamFleetDescriptor(root, instanceId)

		// The external record must survive, byte-identical, and the refusal must
		// not be reported as a successful withdrawal.
		expect(existsSync(externalRecord)).toBe(true)
		expect(readFileSync(externalRecord).equals(before)).toBe(true)
		expect(reported).toBe(false)
	})

	it("refuses to withdraw through a symlinked derived PARENT that holds a valid record for the selected id", () => {
		const root = makeRoot("o1-symlink-parent")
		const instanceId = "o1-symlink-parent-instance"
		const externalParent = makeExternal("o1-symlink-parent")
		// The foreign tree contains a directory with the SAME derived name and a
		// structurally VALID descriptor claiming the selected identity.
		const derivedName = resolveControlSeamFleetInstanceDir(root, instanceId).slice(root.length + 1)
		const externalDir = join(externalParent, derivedName)
		mkdirSync(externalDir, { mode: 0o700 })
		chmodSync(externalDir, 0o700)
		const externalRecord = join(externalDir, "descriptor.json")
		writeFileSync(externalRecord, `${JSON.stringify(descriptorFor(instanceId))}\n`, { mode: 0o600 })
		const before = readFileSync(externalRecord)

		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(externalDir, derivedDir)

		expect(withdrawControlSeamFleetDescriptor(root, instanceId)).toBe(false)
		expect(existsSync(externalRecord)).toBe(true)
		expect(readFileSync(externalRecord).equals(before)).toBe(true)
	})

	it("still withdraws a genuinely owned record inside a safe, owned incarnation directory", () => {
		const root = makeRoot("o1-owned")
		const instanceId = "o1-owned-instance"
		const dir = makeInstanceDir(root, instanceId)
		const record = resolveControlSeamFleetDescriptorPath(root, instanceId)
		writeFileSync(record, `${JSON.stringify(descriptorFor(instanceId))}\n`, { mode: 0o600 })

		expect(withdrawControlSeamFleetDescriptor(root, instanceId)).toBe(true)
		expect(existsSync(record)).toBe(false)
		expect(lstatSync(dir).isDirectory()).toBe(true)
		// Idempotent: already absent is still a safe settlement.
		expect(withdrawControlSeamFleetDescriptor(root, instanceId)).toBe(true)
	})

	it("leaves a record of a DIFFERENT identity alone (never removes a sibling)", () => {
		const root = makeRoot("o1-foreign-record")
		const instanceId = "o1-selected-instance"
		const dir = makeInstanceDir(root, instanceId)
		const record = resolveControlSeamFleetDescriptorPath(root, instanceId)
		writeFileSync(record, `${JSON.stringify(descriptorFor("some-other-incarnation"))}\n`, { mode: 0o600 })
		const before = readFileSync(record)

		expect(withdrawControlSeamFleetDescriptor(root, instanceId)).toBe(false)
		expect(readFileSync(record).equals(before)).toBe(true)
		expect(existsSync(join(dir, "descriptor.json"))).toBe(true)
	})

	it("refuses to remove an incarnation directory reached through a symlink", () => {
		const root = makeRoot("o1-remove-symlink")
		const instanceId = "o1-remove-symlinked"
		const external = makeExternal("o1-remove-symlink")
		writeFileSync(join(external, "owner.json"), ownerRecordFor(instanceId), { mode: 0o600 })
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(external, derivedDir)

		expect(removeControlSeamFleetInstanceDir(root, instanceId)).toBe(false)
		expect(existsSync(join(external, "owner.json"))).toBe(true)
		expect(lstatSync(external).isDirectory()).toBe(true)
	})

	it("prune never removes an external directory reached through a symlink", () => {
		const root = makeRoot("o1-prune-symlink")
		const instanceId = "o1-prune-symlinked"
		const external = makeExternal("o1-prune-symlink")
		const sentinel = join(external, "sentinel.txt")
		writeFileSync(sentinel, "sentinel\n", { mode: 0o600 })
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(external, derivedDir)

		pruneControlSeamFleetInstanceDir(root, instanceId)
		expect(existsSync(sentinel)).toBe(true)
		expect(lstatSync(external).isDirectory()).toBe(true)
	})

	it("a read through a symlinked containing directory is refused by the leaf helper's own boundary", () => {
		const root = makeRoot("o1-read-symlink")
		const instanceId = "o1-read-symlinked"
		const external = makeExternal("o1-read-symlink")
		const externalRecord = join(external, "descriptor.json")
		writeFileSync(externalRecord, `${JSON.stringify(descriptorFor(instanceId))}\n`, { mode: 0o600 })
		const derivedDir = resolveControlSeamFleetInstanceDir(root, instanceId)
		symlinkSync(external, derivedDir)

		const derivedRecord = resolveControlSeamFleetDescriptorPath(root, instanceId)
		expect(() => readControlSeamFleetPrivateFile(derivedRecord, 4096)).toThrowError()
		expect(existsSync(externalRecord)).toBe(true)
	})
})
