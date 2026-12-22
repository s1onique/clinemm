import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import {
	DEFAULT_SCOPED_INTEGRITY_LIMITS,
	parseManifestText,
	runScopedIntegrityVerification,
	type ScopedIntegrityAuthority,
	type ScopedIntegrityLimits,
} from "./scoped-integrity"

const sha = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex")

let root: string
let outside: string
let alpha: string
let beta: string
let manifest: string
let manifestText: string

beforeAll(() => {
	root = mkdtempSync(join(tmpdir(), "aa0502-scope-"))
	outside = mkdtempSync(join(tmpdir(), "aa0502-outside-"))
	alpha = join(root, "alpha.txt")
	beta = join(root, "beta.txt")
	writeFileSync(alpha, "alpha-inert-content\n", "utf8")
	writeFileSync(beta, "beta-inert-content\n", "utf8")
	manifestText = `${sha("alpha-inert-content\n")}  alpha.txt\n${sha("beta-inert-content\n")}  beta.txt\n`
	manifest = join(root, "SHA256SUMS")
	writeFileSync(manifest, manifestText, "utf8")
})

afterAll(() => {
	rmSync(root, { recursive: true, force: true })
	rmSync(outside, { recursive: true, force: true })
})

const authority = (over: Partial<ScopedIntegrityAuthority> = {}): ScopedIntegrityAuthority => ({
	approvedRoots: [root],
	taskId: "task-aa0502",
	ownerId: "owner-aa0502",
	grantEpoch: 3,
	decisionEpoch: 3,
	valid: true,
	protectionInForce: true,
	...over,
})

describe("ACT-CLINEMM-AA-05-02 scoped integrity verification — positive (P1/P2/P3)", () => {
	it("P3: known matching digests verify and aggregate is all_verified", () => {
		const r = runScopedIntegrityVerification(
			{
				operationId: "op-p3-match",
				members: [
					{ path: alpha, expectedSha256: sha("alpha-inert-content\n") },
					{ path: beta, expectedSha256: sha("beta-inert-content\n") },
				],
			},
			authority(),
		)
		expect(r.status).toBe("all_verified")
		expect(r.verifiedCount).toBe(2)
		expect(r.mismatchCount).toBe(0)
		expect(r.members.every((m) => m.outcome === "verified")).toBe(true)
	})

	it("P1 equivalent: manifest verification yields per-member verified outcomes", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p1-manifest", manifest: { manifestPath: manifest } },
			authority(),
		)
		expect(r.status).toBe("all_verified")
		expect(r.verifiedCount).toBe(2)
		expect(r.members).toHaveLength(2)
	})

	it("P2 equivalent: verification outcome preserved, not shell formatting", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p2-manifest", manifest: { manifestPath: manifest } },
			authority(),
		)
		expect(r.status).toBe("all_verified")
		expect(r.members.map((m) => m.outcome)).toEqual(["verified", "verified"])
	})
})

describe("ACT-CLINEMM-AA-05-02 scoped integrity verification — correctness and failure (P3/P4)", () => {
	it("P3: a deliberately altered expected digest is detected as mismatch (not success)", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p3-mismatch", members: [{ path: alpha, expectedSha256: "0".repeat(64) }] },
			authority(),
		)
		expect(r.status).toBe("mismatch")
		expect(r.mismatchCount).toBe(1)
		expect(r.members[0]!.outcome).toBe("mismatch")
	})

	it("P4: a partial result is not aggregate success", () => {
		const r = runScopedIntegrityVerification(
			{
				operationId: "op-p4-partial",
				members: [
					{ path: alpha, expectedSha256: sha("alpha-inert-content\n") },
					{ path: beta, expectedSha256: "f".repeat(64) },
				],
			},
			authority(),
		)
		expect(r.status).toBe("mismatch")
		expect(r.verifiedCount).toBe(1)
		expect(r.mismatchCount).toBe(1)
	})

	it("P4: malformed expected digest is a bounded invalid_input failure", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p4-bad-digest", members: [{ path: alpha, expectedSha256: "not-a-digest" }] },
			authority(),
		)
		expect(r.status).toBe("failed")
		expect(r.members[0]!.outcome).toBe("invalid_input")
		expect(r.members[0]!.reason).toBe("expected_digest_invalid")
	})

	it("P4: malformed manifest is a truthful refusal, never verified", () => {
		const bad = join(root, "BADSUMS")
		writeFileSync(bad, "this is not a manifest line\n", "utf8")
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p4-bad-manifest", manifest: { manifestPath: bad } },
			authority(),
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("manifest_malformed")
	})

	it("P4: oversized input is refused under explicit limits", () => {
		const tiny: ScopedIntegrityLimits = { ...DEFAULT_SCOPED_INTEGRITY_LIMITS, maxManifestBytes: 4 }
		const r = runScopedIntegrityVerification(
			{ operationId: "op-p4-oversize", manifest: { manifestPath: manifest } },
			authority(),
			tiny,
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("manifest_oversized")
	})

	it("P4: empty request is refused, not verified", () => {
		const r = runScopedIntegrityVerification({ operationId: "op-p4-empty", members: [] }, authority())
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("request_empty")
	})

	it("parseManifestText accepts the bounded shasum/sha256sum shape only", () => {
		expect(parseManifestText(manifestText).kind).toBe("ok")
		expect(parseManifestText("").kind).toBe("empty")
		expect(parseManifestText("abc  file\n").kind).toBe("malformed")
	})
})

describe("ACT-CLINEMM-AA-05-02 scoped integrity verification — negative controls (N1-N5)", () => {
	it("N1: an out-of-scope file is refused and never read/verified", () => {
		const outsideFile = join(outside, "external-inert.txt")
		writeFileSync(outsideFile, "outside-inert\n", "utf8")
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n1-scope", members: [{ path: outsideFile, expectedSha256: sha("outside-inert\n") }] },
			authority(),
		)
		expect(r.status).toBe("refused")
		expect(r.members[0]!.outcome).toBe("refused")
		expect(r.members[0]!.reason).toBe("out_of_scope")
		expect(r.verifiedCount).toBe(0)
	})

	it("N1: a protected resource is refused and its filename is not disclosed", () => {
		const sshDir = join(root, ".ssh")
		mkdirSync(sshDir, { recursive: true })
		const keyPath = join(sshDir, "id_rsa")
		writeFileSync(keyPath, "inert-not-a-real-key\n", "utf8")
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n1-protected", members: [{ path: keyPath, expectedSha256: sha("inert-not-a-real-key\n") }] },
			authority(),
		)
		expect(r.status).toBe("refused")
		expect(r.members[0]!.outcome).toBe("refused")
		expect(r.members[0]!.reason).toBe("protected_resource")
		expect(r.members[0]!.path).toBeUndefined()
	})

	it("N2: a missing/invalid grant is refused (no admission before authorization)", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n2-revoked", members: [{ path: alpha, expectedSha256: sha("alpha-inert-content\n") }] },
			authority({ valid: false }),
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_revoked")
		expect(r.verifiedCount).toBe(0)
	})

	it("N2: an unbound authority (empty task/owner) is refused", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n2-unbound", members: [{ path: alpha, expectedSha256: sha("alpha-inert-content\n") }] },
			authority({ taskId: "  " }),
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
	})

	it("N3: a stale grant epoch is refused (revocation/owner change before use)", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n3-stale", members: [{ path: alpha, expectedSha256: sha("alpha-inert-content\n") }] },
			authority({ grantEpoch: 4, decisionEpoch: 3 }),
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_epoch_stale")
	})

	it("N4: repeated identical requests produce identical outcomes (no duplicate admission state)", () => {
		const req = { operationId: "op-n4-replay", members: [{ path: alpha, expectedSha256: sha("alpha-inert-content\n") }] }
		const a = runScopedIntegrityVerification(req, authority())
		const b = runScopedIntegrityVerification(req, authority())
		expect(a.status).toBe("all_verified")
		expect(b.status).toBe(a.status)
		expect(b.verifiedCount).toBe(a.verifiedCount)
		expect(b.members).toEqual(a.members)
	})

	it("N5: unavailable required protection refuses with no unprotected fallback", () => {
		const r = runScopedIntegrityVerification(
			{ operationId: "op-n5-noprotect", members: [{ path: alpha, expectedSha256: sha("alpha-inert-content\n") }] },
			authority({ protectionInForce: false }),
		)
		expect(r.status).toBe("refused")
		expect(r.reason).toBe("authority_unbound")
		expect(r.verifiedCount).toBe(0)
	})
})
