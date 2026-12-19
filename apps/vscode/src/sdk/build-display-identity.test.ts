// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01 (W3 witnesses V01/V02/V07).
//
// Synthetic fixtures at the REAL packaged-provenance seam
// (automatic-incident-build-identity). Source-qualified, not live.
import { createHash } from "node:crypto"
import { mkdir, mkdtemp, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import { ExtensionRegistryInfo } from "@/registry"
import { version as manifestVersion } from "../../package.json"
import {
	computeBuildDisplayIdentity,
	extractValidatedSourceShort,
	formatVerifiedBuildLabel,
	getBuildDisplayIdentity,
	initializeBuildDisplayIdentity,
	resetBuildDisplayIdentityCacheForTests,
} from "./build-display-identity"

const VERSION = ExtensionRegistryInfo.version
const BUNDLE_BYTES = "console.log('bundle')\n"
const BUNDLE_SHA = createHash("sha256").update(BUNDLE_BYTES).digest("hex")
const HEAD_A = "5c056ea5f0000000000000000000000000000000"
const HEAD_B = "abcdef1230000000000000000000000000000000"

async function writeFixture(opts: {
	sourceHead?: string
	extensionVersion?: string
	bundledExtensionSha256?: string
	packageVersion?: string
	withProvenance?: boolean
	withBundle?: boolean
}): Promise<string> {
	const dir = await mkdtemp(join(tmpdir(), "clinemm-build-id-"))
	await writeFile(join(dir, "package.json"), JSON.stringify({ version: opts.packageVersion ?? VERSION }))
	if (opts.withBundle !== false) {
		await mkdir(join(dir, "dist"), { recursive: true })
		await writeFile(join(dir, "dist", "extension.js"), BUNDLE_BYTES)
	}
	if (opts.withProvenance !== false) {
		await writeFile(
			join(dir, "build-provenance.json"),
			JSON.stringify({
				schemaVersion: 1,
				sourceHead: opts.sourceHead,
				extensionVersion: opts.extensionVersion ?? VERSION,
				bundledExtensionSha256: opts.bundledExtensionSha256 ?? BUNDLE_SHA,
			}),
		)
	}
	return dir
}

describe("extractValidatedSourceShort", () => {
	it("accepts a full lowercase 40/64-hex hash and takes the first nine chars", () => {
		expect(extractValidatedSourceShort(HEAD_A)).toBe("5c056ea5f")
		const head64 = `${"5c056ea5f"}${"0".repeat(55)}`
		expect(head64).toHaveLength(64)
		expect(extractValidatedSourceShort(head64)).toBe("5c056ea5f")
	})
	it("rejects partial, uppercase and non-hex values", () => {
		expect(extractValidatedSourceShort("5c056ea5f")).toBeUndefined()
		expect(extractValidatedSourceShort(HEAD_A.toUpperCase())).toBeUndefined()
		expect(extractValidatedSourceShort(`zz${HEAD_A.slice(2)}`)).toBeUndefined()
		expect(extractValidatedSourceShort(undefined)).toBeUndefined()
	})
})

describe("formatVerifiedBuildLabel", () => {
	it("appends the verified source suffix to an unstamped version", () => {
		expect(formatVerifiedBuildLabel("4.1.26", "27812282e")).toBe("4.1.26-27812282e")
	})

	it("does not repeat the suffix of an already stamped installed version", () => {
		expect(formatVerifiedBuildLabel("4.1.26-27812282e", "27812282e")).toBe("4.1.26-27812282e")
	})
})

describe("build display identity", () => {
	afterEach(() => resetBuildDisplayIdentityCacheForTests())

	it("V01: verified provenance yields exact version-head9 label; distinct heads are distinct", async () => {
		const dirA = await writeFixture({ sourceHead: HEAD_A })
		const dirB = await writeFixture({ sourceHead: HEAD_B })
		const a = await computeBuildDisplayIdentity(dirA)
		const b = await computeBuildDisplayIdentity(dirB)
		expect(a.label).toBe(`${VERSION}-5c056ea5f`)
		expect(b.label).toBe(`${VERSION}-abcdef123`)
		expect(a.label).not.toBe(b.label)
		expect(a.tooltip).toBeUndefined()
	})

	it("V02: missing provenance shows version only with an honest tooltip", async () => {
		const dir = await writeFixture({ withProvenance: false })
		const id = await computeBuildDisplayIdentity(dir)
		expect(id.label).toBe(VERSION)
		expect(id.tooltip).toBe("Build commit unavailable")
	})

	it("V02: malformed source HEAD never becomes a displayed SHA", async () => {
		const dir = await writeFixture({ sourceHead: "5C056EA5F" })
		const id = await computeBuildDisplayIdentity(dir)
		expect(id.label).toBe(VERSION)
		expect(id.label).not.toContain("5C056EA5F")
		expect(id.tooltip).toBe("Build commit unavailable")
	})

	it("V02: bundle hash mismatch is reported, never a SHA", async () => {
		const dir = await writeFixture({ sourceHead: HEAD_A, bundledExtensionSha256: "deadbeef" })
		const id = await computeBuildDisplayIdentity(dir)
		expect(id.label).toBe(VERSION)
		expect(id.tooltip).toBe("Build provenance mismatch")
	})

	it("V02: version mismatch is reported, never a SHA", async () => {
		const dir = await writeFixture({ sourceHead: HEAD_A, extensionVersion: "9.9.9" })
		const id = await computeBuildDisplayIdentity(dir)
		expect(id.label).toBe(VERSION)
		expect(id.tooltip).toBe("Build provenance mismatch")
	})

	it("V07: activation resolver reads/verifies once and is cached across calls", async () => {
		const dir = await writeFixture({ sourceHead: HEAD_A })
		await initializeBuildDisplayIdentity(dir)
		const first = await getBuildDisplayIdentity()
		expect(first.label).toBe(`${VERSION}-5c056ea5f`)
		// Mutate the on-disk provenance to a different head: a cached activation
		// identity must keep returning the originally-resolved value.
		await writeFile(
			join(dir, "build-provenance.json"),
			JSON.stringify({
				schemaVersion: 1,
				sourceHead: HEAD_B,
				extensionVersion: VERSION,
				bundledExtensionSha256: BUNDLE_SHA,
			}),
		)
		const second = await getBuildDisplayIdentity()
		const third = await getBuildDisplayIdentity()
		expect(second.label).toBe(`${VERSION}-5c056ea5f`)
		expect(third.label).toBe(`${VERSION}-5c056ea5f`)
	})

	it("ordinary package version contract is unchanged (ExtensionRegistryInfo.version)", () => {
		// ACT-CLINEMM-ACT-ONLY-COMPOSER-BUILD-IDENTITY-01-C1: version-independent
		// contract. The registry version must equal the independently read
		// extension manifest (`apps/vscode/package.json`) — no literal pin to a
		// release number that goes stale on the next bump.
		expect(manifestVersion).toMatch(/^\d+\.\d+\.\d+/)
		expect(VERSION).toBe(manifestVersion)
	})
})
