/**
 * ACT-CLINEMM-IEBC-01-C7 — W1: F05 REAL-SEAM RED DISCRIMINATOR.
 *
 * The C6 model claims `AuthorityFor(LegacyUnknown, mib) == ExportRefusedLegacyUnknown`
 * — a refusal driven SOLELY by absent captured provenance. The REAL production
 * exporter does NOT refuse a legacy artifact for that reason: the manifest
 * preserves the captured provenance truthfully (`incident.budgetProvenance ??
 * unknownIncidentBudgetProvenance()`) and reports a SEPARATE current export
 * authority, while admission is governed ONLY by the actual member-byte sum
 * against the current E.
 *
 * REAL boundary discriminator: a genuine valid legacy artifact (no captured
 * budget provenance) is persisted, restored, exported through
 * `buildAutomaticIncidentExportBundle` and written by the REAL
 * `writeAutomaticIncidentZip`; the REAL ZIP bytes are read back.
 *
 * Classification: SYNTHETIC_REAL.
 */

import { createHash } from "node:crypto"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { inflateRawSync } from "node:zlib"
import { describe, expect, it } from "vitest"
import type { AutomaticIncident } from "../automatic-incident-capture"
import { buildAutomaticIncidentExportBundle, writeAutomaticIncidentZip } from "../automatic-incident-export"
import { persistAutomaticIncident, restoreAutomaticIncidents } from "../automatic-incident-persistence"
import { incidentWithPayload, POLICY_2, POLICY_8, withTempStore } from "./fixtures/iebc01-c6-fixtures"

/** INDEPENDENT minimal ZIP reader over the REAL archive bytes (central dir + inflate). */
function readZipEntries(buf: Buffer): Array<{ name: string; size: number; data: Buffer }> {
	let eocd = -1
	for (let i = buf.length - 22; i >= 0; i--) {
		if (buf.readUInt32LE(i) === 0x06054b50) {
			eocd = i
			break
		}
	}
	if (eocd < 0) {
		throw new Error("no ZIP end-of-central-directory record")
	}
	const count = buf.readUInt16LE(eocd + 10)
	let offset = buf.readUInt32LE(eocd + 16)
	const entries: Array<{ name: string; size: number; data: Buffer }> = []
	for (let n = 0; n < count; n++) {
		if (buf.readUInt32LE(offset) !== 0x02014b50) {
			throw new Error("bad central directory header")
		}
		const method = buf.readUInt16LE(offset + 10)
		const compSize = buf.readUInt32LE(offset + 20)
		const size = buf.readUInt32LE(offset + 24)
		const nameLen = buf.readUInt16LE(offset + 28)
		const extraLen = buf.readUInt16LE(offset + 30)
		const commentLen = buf.readUInt16LE(offset + 32)
		const localOffset = buf.readUInt32LE(offset + 42)
		const name = buf.subarray(offset + 46, offset + 46 + nameLen).toString("utf8")
		const lhNameLen = buf.readUInt16LE(localOffset + 26)
		const lhExtraLen = buf.readUInt16LE(localOffset + 28)
		const start = localOffset + 30 + lhNameLen + lhExtraLen
		const raw = buf.subarray(start, start + compSize)
		const data = method === 0 ? Buffer.from(raw) : inflateRawSync(raw)
		entries.push({ name, size, data })
		offset += 46 + nameLen + extraLen + commentLen
	}
	return entries
}

/** The manifest member, parsed from the ACTUAL bundle contents. */
function manifestOf(bundle: { files: ReadonlyArray<{ path: string; contents: string }> }): {
	budgetProvenance?: { captured?: { status?: string }; currentExportAuthority?: Record<string, unknown> }
} {
	const member = bundle.files.find((f) => f.path.endsWith("manifest.json"))
	if (!member) {
		throw new Error("the export bundle has no manifest.json member")
	}
	return JSON.parse(member.contents) as {
		budgetProvenance?: { captured?: { status?: string }; currentExportAuthority?: Record<string, unknown> }
	}
}

/** A real legacy artifact: an incident with NO captured budgetProvenance field. */
function legacyIncident(incidentId: string): AutomaticIncident {
	const incident = incidentWithPayload(1000, incidentId) as AutomaticIncident & { budgetProvenance?: unknown }
	if ("budgetProvenance" in incident && incident.budgetProvenance !== undefined) {
		throw new Error("the legacy fixture must carry NO captured budget provenance")
	}
	return incident
}

describe("IEBC-01-C7 W1 F05 — REAL-SEAM RED: absent captured provenance is NOT an export refusal", () => {
	it("F05-LEGACY-RED: a real legacy artifact exports ADMITTED under the current E, captured UNKNOWN reported separately", async () => {
		const eight = POLICY_8()
		const two = POLICY_2()
		expect(eight.exportMemberBytes).toBe(33554432)
		expect(two.exportMemberBytes).toBe(8388608)

		await withTempStore("iebc01c7-f05-red-", async (dir) => {
			const context = { globalStorageUri: { fsPath: dir } }
			await persistAutomaticIncident(context, legacyIncident("legacy-subject"), undefined, eight)
			const restored = await restoreAutomaticIncidents(context)
			const incident = restored.incidents.find((i) => i.incidentId === "legacy-subject")
			expect(incident, "the legacy artifact was persisted and restored").toBeDefined()
			if (!incident) {
				throw new Error("the legacy incident was not restored")
			}
			expect((incident as { budgetProvenance?: unknown }).budgetProvenance).toBeUndefined()

			// ---- current 2 MiB (lowered): current authority governs E ----
			const bundleTwo = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: two,
			} as never)
			const manifestTwo = manifestOf(bundleTwo as never)
			expect(manifestTwo.budgetProvenance?.captured?.status).toBe("UNKNOWN")
			expect(manifestTwo.budgetProvenance?.currentExportAuthority).toBeDefined()
			expect(manifestTwo.budgetProvenance?.currentExportAuthority?.configuredMib).toBe(2)
			expect(manifestTwo.budgetProvenance?.currentExportAuthority?.exportMemberBytes).toBe(8388608)

			let independent = 0
			for (const f of bundleTwo.files) {
				independent += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundleTwo.totalBytes, "no self-reported cost").toBe(independent)
			expect(
				bundleTwo.files.some((f) => f.path.endsWith("manifest.json")),
				"manifest member present",
			).toBe(true)

			// ADMITTED: absence of captured provenance is NOT a refusal.
			expect(independent).toBeLessThanOrEqual(two.exportMemberBytes)
			const zipTwo = join(dir, "legacy-lowered.zip")
			await writeAutomaticIncidentZip(bundleTwo, zipTwo, two)
			const entries = readZipEntries(await readFile(zipTwo))
			expect(entries.length, "the archive holds every member").toBe(bundleTwo.files.length)
			for (const f of bundleTwo.files) {
				const z = entries.find((e) => e.name === f.path)
				expect(z, `missing archive member ${f.path}`).toBeDefined()
				if (!z) {
					continue
				}
				const expectedBytes = Buffer.byteLength(f.contents, "utf8")
				expect(z.size, `declared size ${f.path}`).toBe(expectedBytes)
				expect(z.data.byteLength, `inflated size ${f.path}`).toBe(expectedBytes)
				expect(createHash("sha256").update(z.data).digest("hex")).toBe(
					createHash("sha256").update(Buffer.from(f.contents, "utf8")).digest("hex"),
				)
			}

			// ---- current 8 MiB (default): legacy UNKNOWN, larger E, ADMITTED ----
			const bundleEight = buildAutomaticIncidentExportBundle({
				incident,
				buildIdentity: { schemaVersion: 1, status: "UNOBSERVED" } as never,
				budgetPolicy: eight,
			} as never)
			const manifestEight = manifestOf(bundleEight as never)
			expect(manifestEight.budgetProvenance?.captured?.status).toBe("UNKNOWN")
			expect(manifestEight.budgetProvenance?.currentExportAuthority?.exportMemberBytes).toBe(33554432)
			let independentEight = 0
			for (const f of bundleEight.files) {
				independentEight += Buffer.byteLength(f.contents, "utf8")
			}
			expect(bundleEight.totalBytes).toBe(independentEight)
			expect(independentEight).toBeLessThanOrEqual(eight.exportMemberBytes)
			const zipEight = join(dir, "legacy-default.zip")
			await writeAutomaticIncidentZip(bundleEight, zipEight, eight)
			expect(readZipEntries(await readFile(zipEight)).length).toBe(bundleEight.files.length)
		})
	})
})
