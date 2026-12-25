/**
 * ACT-CLINEMM-AA-05-29-C1-BOUNDED-SESSION-EVIDENCE-PUBLICATION-01 (W2).
 *
 * REAL-SEAM RED/GREEN witnesses for the ONE product change: an explicitly
 * authorized request can obtain and durably retain a typed host-produced
 * repository custody observation, bound to its session/task, repository and
 * observed subject, in the host-designated evidence destination OUTSIDE the
 * audited workspace.
 *
 * Every asserted fact is emitted as an `AA0529C1_OBS|key|field=value|...` row
 * ONLY when the REAL production seam actually produced it. Inert disposable Git
 * and session fixtures under os.tmpdir() only; nothing here touches the operator
 * workspace, HOME, credentials, stashes or packaging checkouts.
 *
 * NOT LIVE. NOT a replay. These rows are NOT the user's installed evidence.
 */
import { execFileSync } from "node:child_process"
import { createHash } from "node:crypto"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it } from "vitest"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME,
	type CaptureRepositoryCustodyResult,
	createCaptureRepositoryCustodyTool,
	REPOSITORY_CUSTODY_ASSURANCE,
	REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES,
	REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
	REPOSITORY_CUSTODY_RECEIPT_KIND,
	REPOSITORY_CUSTODY_RECEIPT_SCHEMA,
	type RepositoryCustodyPublicationGrantSnapshot,
	type RepositoryCustodyPublicationHost,
	repositoryIdentityFor,
	runCaptureRepositoryCustodyToolRequest,
} from "./repository-custody-publication"
import {
	createVscodeRepositoryCustodyPublicationHost,
	resetRepositoryCustodyPublicationBudgetForTesting,
} from "./repository-custody-publication-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { runInspectGitToolRequest } from "./repository-inspection-tool"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"

const GIT_ENV: Record<string, string> = {
	PATH: process.env.PATH ?? "/usr/bin:/bin",
	LC_ALL: "C",
	LANG: "C",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_SYSTEM: "/dev/null",
	GIT_TERMINAL_PROMPT: "0",
	GIT_OPTIONAL_LOCKS: "0",
	HOME: os.tmpdir(),
}

function gitRun(cwd: string, args: string[]): Buffer {
	return execFileSync("git", ["-c", "commit.gpgsign=false", "-c", "core.fsmonitor=false", ...args], {
		cwd,
		env: GIT_ENV,
		maxBuffer: 8 * 1024 * 1024,
	})
}

const disposables: string[] = []
function tempDir(prefix: string): string {
	const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)))
	disposables.push(dir)
	return dir
}

afterEach(() => {
	closeTWLEvidenceLocationGrants()
	resetRepositoryCustodyPublicationBudgetForTesting()
	while (disposables.length > 0) {
		const dir = disposables.pop() as string
		fs.rmSync(dir, { recursive: true, force: true })
	}
})

/** Emit a production-observed row. Only called after a real seam observation. */
function emitObs(key: string, fields: Record<string, string | number | boolean>): void {
	const out = process.env.AA0529C1_OUT
	if (!out) return
	const line = `AA0529C1_OBS|${key}|${Object.entries(fields)
		.map(([k, v]) => `${k}=${v}`)
		.join("|")}\n`
	fs.appendFileSync(out, line)
}

function initRepo(prefix: string): string {
	const dir = tempDir(prefix)
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	return dir
}

function commitAll(dir: string, message: string): string {
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", message])
	return gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
}

const SESSION_ID = "aa0529c1sess"
const TASK_ID = "aa0529c1task"
const TOOL_CONTEXT = {} as never

function unboundInspectionHost(): RepositoryInspectionHost {
	return { resolveAuthorityRevision: () => undefined, resolveAuthority: () => undefined }
}

/** Host test ingress: the read-authority identity/liveness fixture. */
function readAuthorityFixture(identity: number, live: () => boolean): SessionCodeIntelligenceReadAuthority {
	return {
		identity,
		isLive: live,
		isReady: live,
		resolveReadAuthority: () => (live() ? true : "unavailable"),
		initialize: async () => undefined,
		dispose: async () => undefined,
	}
}

interface Harness {
	readonly root: string
	readonly sessionsDir: string
	readonly evidenceDir: string
	readonly destinationIncarnation: string
	readonly repositoryId: string
	readonly inspection: RepositoryInspectionHost
	readonly publication: RepositoryCustodyPublicationHost
	readonly setLive: (live: boolean) => void
	readonly setAuthorityIdentity: (identity: number) => void
}

/**
 * ACT-CLINEMM-AA-05-29-C2. The three authority facts every publication-host
 * DOUBLE must now state, added when the C2 repair made the independent
 * publication authorization and the storage-containment premise explicit.
 *
 * A double supplies a DECLARED premise at the genuine host decision boundary —
 * it never re-implements the policy under test.
 */
function hostAuthorityDefaults(input: {
	readonly containment?: "supported" | "unsupported"
	readonly grant?: RepositoryCustodyPublicationGrantSnapshot | undefined
}): Pick<
	RepositoryCustodyPublicationHost,
	"resolveStorageContainment" | "resolvePublicationGrantRevision" | "resolvePublicationGrant"
> {
	return {
		resolveStorageContainment: () => input.containment ?? "supported",
		resolvePublicationGrantRevision: () => input.grant?.revision,
		resolvePublicationGrant: (grantDecisionEpoch: number) =>
			input.grant?.revision === grantDecisionEpoch ? input.grant : undefined,
	}
}

/** The host-owned, INDEPENDENT publication authorization for THIS fixture. */
function fixtureGrant(h: { destinationIncarnation: string; repositoryId: string }): RepositoryCustodyPublicationGrantSnapshot {
	return {
		grantId: "aa0529c1-fixture-grant",
		revision: 1,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		ownerId: SESSION_ID,
		repositoryId: h.repositoryId,
		destinationIncarnation: h.destinationIncarnation,
		purpose: REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
		valid: true,
	}
}

/** Build the REAL publication host over a REAL evidence-location grant. */
function harnessFor(root: string, options?: { sessionId?: string; taskId?: string }): Harness {
	const sessionId = options?.sessionId ?? SESSION_ID
	const taskId = options?.taskId ?? TASK_ID
	const sessionsDir = tempDir("aa0529c1-sessions-")
	const location = openTWLEvidenceLocation({ sessionId, sessionsDir })
	expect(location.kind).toBe("granted")
	if (location.kind !== "granted") throw new Error("evidence location refused")
	let live = true
	let identity = 1
	const authority: SessionCodeIntelligenceReadAuthority = {
		get identity() {
			return identity
		},
		isLive: () => live,
		isReady: () => live,
		resolveReadAuthority: () => (live ? true : "unavailable"),
		initialize: async () => undefined,
		dispose: async () => undefined,
	}
	const publication = createVscodeRepositoryCustodyPublicationHost({
		authority,
		resolveEvidenceLocation: () => location.location,
		resolveActiveOwner: () => ({ sessionId, taskId }),
		resolveWorkspaceTrust: () => true,
		// ACT-CLINEMM-AA-05-29-C2 UPDATE (necessary, superseded defect).
		//
		// C1 asserted that a live OBSERVATION grant plus the pinned evidence
		// location was sufficient to publish. That expectation ENCODED DEFECT A
		// and is superseded here: this harness now supplies the INDEPENDENT
		// publication authorization the production seam requires, bound to this
		// session/task/owner, THIS repository and THIS pinned incarnation, for
		// the one fixed purpose.
		//
		// The containment premise is DECLARED, not proved: "supported" is the
		// injected host decision boundary for a fixture whose destination the
		// test itself owns. Production declares `unsupported` (see
		// createVscodeRepositoryCustodyPublicationHost) and therefore withholds
		// the whole route.
		resolveStorageContainment: () => "supported",
		resolvePublicationGrant: () => ({
			grantId: "aa0529c1-fixture-grant",
			revision: 1,
			sessionId,
			taskId,
			ownerId: sessionId,
			repositoryId: repositoryIdentityFor(root),
			destinationIncarnation: location.location.roots()[0] as string,
			purpose: REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
			valid: true,
		}),
	})
	const inspection: RepositoryInspectionHost = {
		resolveAuthorityRevision: () => 1,
		resolveAuthority: (decisionEpoch: number) =>
			decisionEpoch !== 1
				? undefined
				: {
						authorizedRoot: root,
						taskId,
						ownerId: sessionId,
						grantEpoch: 1,
						decisionEpoch,
						valid: true,
						resolvePathAuthority: () => true,
					},
	}
	return {
		root,
		sessionsDir,
		evidenceDir: location.location.path,
		destinationIncarnation: location.location.roots()[0] as string,
		repositoryId: repositoryIdentityFor(root),
		inspection,
		publication,
		setLive: (next: boolean) => {
			live = next
		},
		setAuthorityIdentity: (next: number) => {
			identity = next
		},
	}
}

function evidenceEntries(dir: string): string[] {
	try {
		return fs.readdirSync(dir).sort()
	} catch {
		return []
	}
}

function readReceipt(evidenceDir: string, name: string): Record<string, unknown> | undefined {
	try {
		return JSON.parse(fs.readFileSync(path.join(evidenceDir, name), "utf8")) as Record<string, unknown>
	} catch {
		return undefined
	}
}

function publishedOk(result: CaptureRepositoryCustodyResult): boolean {
	return result.status === "published" && typeof result.receiptName === "string"
}

// ---------------------------------------------------------------------------
// W2.1 ENTRY / NECESSITY — RED at the incumbent route, GREEN at the new one
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 ENTRY — the incumbent read route publishes nothing", () => {
	it("inspect_git returns real custody facts and creates NO artifact anywhere", async () => {
		const root = initRepo("aa0529c1-red-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const h = harnessFor(root)

		const before = evidenceEntries(h.evidenceDir)
		const inspected = await runInspectGitToolRequest({ operationId: "red-inspect" }, TOOL_CONTEXT, h.inspection)
		const after = evidenceEntries(h.evidenceDir)
		const porcelain = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()

		expect(inspected.status).toBe("complete")
		expect(inspected.headSha).toBe(head)
		// RED: the incumbent route produced FACTS and ZERO durable artifacts.
		expect(before).toEqual([])
		expect(after).toEqual([])
		expect(porcelain).toBe("")
		emitObs("entry-red-incumbent", {
			inspectionStatus: inspected.status,
			subjectsObserved: inspected.headSha === head,
			artifactsBefore: before.length,
			artifactsAfter: after.length,
			published: false,
			workspaceStillClean: porcelain === "",
		})
	})

	it("the incumbent read tool refuses any EXTRA input field (no publication route through it)", async () => {
		const root = initRepo("aa0529c1-red-input-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)

		// A caller trying to make the read tool publish is refused by the closed
		// schema — and nothing is created.
		const attempted = await runInspectGitToolRequest(
			{ operationId: "red-extra", path: "/tmp/escape", publish: true } as never,
			TOOL_CONTEXT,
			h.inspection,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(attempted.status).toBe("refused")
		expect(attempted.headSha).toBeUndefined()
		expect(entries).toEqual([])
		emitObs("entry-red-extra-field", {
			refused: attempted.status === "refused",
			artifactsCreated: entries.length,
		})
	})

	it("GREEN: the SAME material objective is achievable through the new registered route", async () => {
		const root = initRepo("aa0529c1-green-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "green-1" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		const bytes = result.receiptName === undefined ? undefined : readReceipt(h.evidenceDir, result.receiptName)

		expect(result.status).toBe("published")
		expect(entries.length).toBe(1)
		expect(bytes?.schema).toBe(REPOSITORY_CUSTODY_RECEIPT_SCHEMA)
		expect((bytes?.subject as { headSha?: string } | undefined)?.headSha).toBe(head)
		emitObs("entry-green", {
			published: result.status === "published",
			artifactsCreated: entries.length,
			receiptSchemaBound: bytes?.schema === REPOSITORY_CUSTODY_RECEIPT_SCHEMA,
			observedHeadBound: (bytes?.subject as { headSha?: string } | undefined)?.headSha === head,
		})
	})

	it("ABLATION: with the publication capability removed the objective fails and mints nothing", async () => {
		const root = initRepo("aa0529c1-ablation-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		// Ablation = remove ONLY the publication capability (the owning change).
		// ACT-CLINEMM-AA-05-29-C2: the ablation now removes ONLY the capability.
		// The independent publication authorization and the containment premise
		// are held FIXED so the capability remains the single causal variable.
		const ablatedHost: RepositoryCustodyPublicationHost = {
			...hostAuthorityDefaults({ grant: fixtureGrant(h) }),
			resolvePublicationRevision: () => undefined,
			resolvePublicationAuthority: () => undefined,
		}

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "ablation-1" },
			TOOL_CONTEXT,
			h.inspection,
			ablatedHost,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("publication_authority_unavailable")
		expect(result.receiptName).toBeUndefined()
		expect(entries).toEqual([])
		emitObs("entry-ablation", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
			receiptMinted: result.receiptName !== undefined,
		})
	})
})

// ---------------------------------------------------------------------------
// W2.2 POSITIVE CUSTODY — real clean / dirty / detached fixtures + readback
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 POSITIVE — real observed subject, honest receipt, real readback", () => {
	it("clean fixture: published receipt carries the ACTUAL head/tree/branch and clean booleans", async () => {
		const root = initRepo("aa0529c1-clean-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const tree = gitRun(root, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
		const branch = gitRun(root, ["rev-parse", "--abbrev-ref", "HEAD"]).toString("utf8").trim()
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "pos-clean" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const receipt = result.receiptName === undefined ? undefined : readReceipt(h.evidenceDir, result.receiptName)
		const subject = receipt?.subject as Record<string, unknown> | undefined
		const rawBytes =
			result.receiptName === undefined ? Buffer.alloc(0) : fs.readFileSync(path.join(h.evidenceDir, result.receiptName))
		const readbackDigest = createHash("sha256").update(rawBytes).digest("hex")
		const porcelainAfter = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()

		expect(publishedOk(result)).toBe(true)
		expect(subject?.headSha).toBe(head)
		expect(subject?.treeSha).toBe(tree)
		expect(subject?.branch).toBe(branch)
		expect(subject?.detached).toBe(false)
		expect(subject?.dirty).toBe(false)
		expect(subject?.staged).toBe(false)
		expect(subject?.unstaged).toBe(false)
		expect(subject?.untracked).toBe(false)
		// Independent Git readback: the audited repository is unchanged.
		expect(porcelainAfter).toBe("")
		expect(gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()).toBe(head)
		emitObs("positive-clean", {
			published: publishedOk(result),
			headBound: subject?.headSha === head,
			treeBound: subject?.treeSha === tree,
			branchBound: subject?.branch === branch,
			detachedFalse: subject?.detached === false,
			cleanBooleans: subject?.dirty === false && subject?.staged === false,
			untrackedFalse: subject?.untracked === false,
			readbackDigestMatches: readbackDigest === result.sha256,
			sizeMatches: rawBytes.byteLength === result.sizeBytes,
			workspaceUnchanged: porcelainAfter === "",
		})
	})

	it("dirty fixture stays honestly dirty (tracked + staged + untracked)", async () => {
		const root = initRepo("aa0529c1-dirty-")
		fs.writeFileSync(path.join(root, "tracked.txt"), "one\n", "utf8")
		commitAll(root, "base")
		fs.writeFileSync(path.join(root, "tracked.txt"), "modified\n", "utf8")
		fs.writeFileSync(path.join(root, "staged.txt"), "s\n", "utf8")
		gitRun(root, ["add", "staged.txt"])
		fs.writeFileSync(path.join(root, "untracked.txt"), "u\n", "utf8")
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "pos-dirty" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const receipt = result.receiptName === undefined ? undefined : readReceipt(h.evidenceDir, result.receiptName)
		const subject = receipt?.subject as Record<string, unknown> | undefined
		const porcelainAfter = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()

		expect(publishedOk(result)).toBe(true)
		expect(subject?.dirty).toBe(true)
		expect(subject?.staged).toBe(true)
		expect(subject?.unstaged).toBe(true)
		expect(subject?.untracked).toBe(true)
		// The publication must not touch the source state (still the same dirt).
		expect(porcelainAfter.split("\n").length).toBe(3)
		emitObs("positive-dirty", {
			published: publishedOk(result),
			dirtyTrue: subject?.dirty === true,
			stagedTrue: subject?.staged === true,
			unstagedTrue: subject?.unstaged === true,
			untrackedTrue: subject?.untracked === true,
			dirtyStatePreserved: porcelainAfter.split("\n").length === 3,
		})
	})
})

// ---------------------------------------------------------------------------
// W2.3 SEPARATE AUTHORITY — observation is never publication authority
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 AUTHORITY — a separate live publication capability is required", () => {
	it("observation allowed, publication DENIED: no capability, no side effect", async () => {
		const root = initRepo("aa0529c1-auth-denied-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const h = harnessFor(root)
		const capabilityless: RepositoryCustodyPublicationHost = {
			// ACT-CLINEMM-AA-05-29-C2: the grant and containment premise are held
			// FIXED; the capability is the single absent fact under test.
			...hostAuthorityDefaults({ grant: fixtureGrant(h) }),
			resolvePublicationRevision: () => 1,
			resolvePublicationAuthority: (decisionEpoch: number) => ({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				ownerId: SESSION_ID,
				publicationEpoch: 1,
				decisionEpoch,
				valid: true,
				capability: undefined,
			}),
		}
		const observed = await runInspectGitToolRequest({ operationId: "auth-observe" }, TOOL_CONTEXT, h.inspection)
		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "auth-denied" },
			TOOL_CONTEXT,
			h.inspection,
			capabilityless,
		)
		const entries = evidenceEntries(h.evidenceDir)

		expect(observed.status).toBe("complete")
		expect(observed.headSha).toBe(head)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("destination_unavailable")
		expect(result.receiptName).toBeUndefined()
		expect(entries).toEqual([])
		emitObs("authority-observation-not-publication", {
			observationPermitted: observed.status === "complete" && observed.headSha === head,
			publicationRefused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
		})
	})

	it("a publication capability for ANOTHER task/session is not authority for this one", async () => {
		const root = initRepo("aa0529c1-auth-other-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const otherPrincipal: RepositoryCustodyPublicationHost = {
			// ACT-CLINEMM-AA-05-29-C2: the authorization and containment premise
			// cover THIS principal; the FOREIGN capability is the fact under test.
			...hostAuthorityDefaults({ grant: fixtureGrant(h) }),
			resolvePublicationRevision: () => 1,
			resolvePublicationAuthority: (decisionEpoch: number) => ({
				sessionId: "other-session",
				taskId: "other-task",
				ownerId: "other-session",
				publicationEpoch: 1,
				decisionEpoch,
				valid: true,
				capability: {
					sessionId: "other-session",
					taskId: "other-task",
					ownerId: "other-session",
					destinationIncarnation: h.evidenceDir,
					stillLive: () => true,
					commit: async () => ({ kind: "refused", cause: "write_failed" }),
				},
			}),
		}

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "auth-other" },
			TOOL_CONTEXT,
			h.inspection,
			otherPrincipal,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("publication_principal_mismatch")
		expect(entries).toEqual([])
		emitObs("authority-wrong-principal", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
		})
	})
})

describe("AA-05-29-C1 AUTHORITY — absent, revoked and cancelled", () => {
	it("absent observation authority refuses even when a writer capability exists", async () => {
		const root = initRepo("aa0529c1-auth-noobs-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "auth-noobs" },
			TOOL_CONTEXT,
			unboundInspectionHost(),
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("observation_authority_unavailable")
		expect(entries).toEqual([])
		emitObs("authority-absent-observation", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
		})
	})

	it("a capability that is no longer live at the commit boundary publishes nothing", async () => {
		const root = initRepo("aa0529c1-auth-revoked-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const dying: RepositoryCustodyPublicationHost = {
			// ACT-CLINEMM-AA-05-29-C2: the authorization and containment premise
			// hold; the dying capability is the single fact under test.
			...hostAuthorityDefaults({ grant: fixtureGrant(h) }),
			resolvePublicationRevision: () => 1,
			resolvePublicationAuthority: (decisionEpoch: number) => ({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				ownerId: SESSION_ID,
				publicationEpoch: 1,
				decisionEpoch,
				valid: true,
				capability: {
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					ownerId: SESSION_ID,
					destinationIncarnation: h.evidenceDir,
					stillLive: () => false,
					commit: async () => ({ kind: "refused", cause: "write_failed" }),
				},
			}),
		}

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "auth-revoked" },
			TOOL_CONTEXT,
			h.inspection,
			dying,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.reason).toBe("destination_incarnation_lost")
		expect(entries).toEqual([])
		emitObs("authority-revoked-at-commit", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
		})
	})

	it("cancellation before the commit point publishes nothing", async () => {
		const root = initRepo("aa0529c1-cancel-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const controller = new AbortController()
		controller.abort()

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "cancel-1" },
			{ signal: controller.signal } as never,
			h.inspection,
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("cancelled")
		expect(result.reason).toBe("cancelled")
		expect(entries).toEqual([])
		emitObs("authority-cancelled", {
			cancelled: result.status === "cancelled",
			artifactsCreated: entries.length,
			receiptMinted: result.receiptName !== undefined,
		})
	})
})

// ---------------------------------------------------------------------------
// W2.4 CLOSED INPUT — the request can express NOTHING but a correlation id
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 CLOSED INPUT — no path, root, content, kind or overwrite", () => {
	it("refuses every extra field (path, root, filename, content, overwrite, kind, session, subject, command)", async () => {
		const root = initRepo("aa0529c1-closed-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)

		const attempts: Array<Record<string, unknown>> = [
			{ operationId: "c1", path: "/tmp/escape.json" },
			{ operationId: "c2", root: "/" },
			{ operationId: "c3", filename: "evil.json" },
			{ operationId: "c4", content: "forged bytes" },
			{ operationId: "c5", overwrite: true },
			{ operationId: "c6", kind: "verified_receipt" },
			{ operationId: "c7", sessionId: "other" },
			{ operationId: "c8", subject: { headSha: "0".repeat(40) } },
			{ operationId: "c9", command: "rm -rf /" },
			{ operationId: "c10", append: true },
		]
		const reasons: string[] = []
		for (const attempt of attempts) {
			const result = await runCaptureRepositoryCustodyToolRequest(attempt, TOOL_CONTEXT, h.inspection, h.publication)
			reasons.push(String(result.reason))
		}
		const entries = evidenceEntries(h.evidenceDir)
		expect(reasons.every((r) => r === "request_invalid")).toBe(true)
		expect(entries).toEqual([])
		// No file was created anywhere under the disposable sessions tree either.
		expect(evidenceEntries(h.sessionsDir)).toEqual([`${SESSION_ID}.evidence`])
		emitObs("closed-input", {
			attempts: attempts.length,
			allRefused: reasons.every((r) => r === "request_invalid"),
			artifactsCreated: entries.length,
			sessionsDirEntries: evidenceEntries(h.sessionsDir).length,
		})
	})

	it("a hostile operationId never becomes a filename and never escapes the destination", async () => {
		const root = initRepo("aa0529c1-hostile-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const hostile = "../../../evil\u0000/../../escape.json"

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: hostile },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		const name = result.receiptName ?? ""
		const nameIsFixedGrammar = /^custody-observation-[0-9a-f]{32}\.json$/.test(name)
		const escaped = name.includes("/") || name.includes("..") || name.includes("\u0000")

		expect(publishedOk(result)).toBe(true)
		expect(nameIsFixedGrammar).toBe(true)
		expect(escaped).toBe(false)
		expect(entries).toEqual([name])
		emitObs("closed-hostile-operation-id", {
			published: publishedOk(result),
			remoteNameMatchesFixedGrammar: nameIsFixedGrammar,
			nameEscapesDestination: escaped,
			artifactsCreated: entries.length,
		})
	})

	it("a refused observation cannot publish a success receipt", async () => {
		const root = initRepo("aa0529c1-refused-obs-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const brokenInspection: RepositoryInspectionHost = {
			resolveAuthorityRevision: () => 1,
			resolveAuthority: (decisionEpoch: number) =>
				decisionEpoch !== 1
					? undefined
					: {
							authorizedRoot: path.join(root, "does-not-exist"),
							taskId: TASK_ID,
							ownerId: SESSION_ID,
							grantEpoch: 1,
							decisionEpoch,
							valid: true,
							resolvePathAuthority: () => true,
						},
		}

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "refused-obs" },
			TOOL_CONTEXT,
			brokenInspection,
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.receiptName).toBeUndefined()
		expect(entries).toEqual([])
		emitObs("closed-refused-observation", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entries.length,
			receiptMinted: result.receiptName !== undefined,
		})
	})
})

// ---------------------------------------------------------------------------
// W2.5 LIFECYCLE AND INTEGRITY — real filesystem negatives + adapter faults
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 LIFECYCLE — destination incarnation and collisions", () => {
	it("a REPLACED destination directory authorizes nothing (pinned incarnation lost)", async () => {
		const root = initRepo("aa0529c1-replaced-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		// Replace the pinned evidence directory at the same pathname.
		fs.rmSync(h.evidenceDir, { recursive: true, force: true })
		fs.mkdirSync(h.evidenceDir)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "lifecycle-replaced" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const entriesAfter = evidenceEntries(h.evidenceDir)
		expect(result.status).toBe("refused")
		expect(result.receiptName).toBeUndefined()
		expect(entriesAfter).toEqual([])
		emitObs("lifecycle-replaced-destination", {
			refused: result.status === "refused",
			reason: String(result.reason),
			artifactsCreated: entriesAfter.length,
		})
	})

	it("a disposed grant authorizes nothing", () => {
		const sessionsDir = tempDir("aa0529c1-disposed-")
		const opened = openTWLEvidenceLocation({ sessionId: "aa0529c1disposed", sessionsDir })
		expect(opened.kind).toBe("granted")
		if (opened.kind !== "granted") return
		expect(opened.location.roots().length).toBe(1)
		opened.location.dispose()
		const afterDispose = opened.location.roots()
		expect(afterDispose.length).toBe(0)
		emitObs("lifecycle-disposed-grant", {
			disposedAuthorizesNothing: afterDispose.length === 0,
		})
	})

	it("a pre-existing REGULAR file at the receipt name is never overwritten (conflict)", async () => {
		const root = initRepo("aa0529c1-collide-regular-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "collide" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(publishedOk(first)).toBe(true)
		const name = first.receiptName as string
		// Replace the receipt with DIFFERENT bytes at the SAME name.
		fs.writeFileSync(path.join(h.evidenceDir, name), '{"forged":true}\n', "utf8")
		const forgedBefore = fs.readFileSync(path.join(h.evidenceDir, name), "utf8")

		const second = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "collide" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const forgedAfter = fs.readFileSync(path.join(h.evidenceDir, name), "utf8")
		expect(second.status).toBe("refused")
		// ACT-CLINEMM-AA-05-29-C2 SUPERSEDED EXPECTATION (necessary): C1 expected
		// `collision` because the adapter accepted the forged bytes for their
		// claimed identity at face value. A forged candidate now fails strict
		// receipt validation and is reported as `receipt_integrity_invalid`. The
		// material assertion — never overwritten, no clobber — is unchanged.
		expect(second.reason).toBe("receipt_integrity_invalid")
		// The existing entry is untouched: no clobber, no rename-over.
		expect(forgedAfter).toBe(forgedBefore)
		emitObs("lifecycle-collision-regular", {
			refused: second.status === "refused",
			reason: String(second.reason),
			existingEntryUntouched: forgedAfter === forgedBefore,
		})
	})

	it("an IDENTICAL replay is idempotent: one logical artifact, no second receipt", async () => {
		const root = initRepo("aa0529c1-idempotent-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "idem" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const second = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "idem" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const entries = evidenceEntries(h.evidenceDir)
		expect(publishedOk(first)).toBe(true)
		expect(publishedOk(second), `second=${JSON.stringify(second)}`).toBe(true)
		expect(entries.length).toBe(1)
		expect(second.receiptName).toBe(first.receiptName)
		emitObs("lifecycle-idempotent-replay", {
			firstPublished: publishedOk(first),
			secondPublished: publishedOk(second),
			artifacts: entries.length,
			sameReceiptName: second.receiptName === first.receiptName,
			secondFlaggedDuplicate: second.duplicate === true,
		})
	})
})

describe("AA-05-29-C1 LIFECYCLE — symlink, hard link, adapter faults and bounds", () => {
	it("a SYMBOLIC LINK occupying the receipt name is refused, and its target survives", async () => {
		const root = initRepo("aa0529c1-symlink-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "sym" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(publishedOk(first)).toBe(true)
		const name = first.receiptName as string
		const target = path.join(tempDir("aa0529c1-symtarget-"), "target.json")
		fs.writeFileSync(target, "TARGET\n", "utf8")
		fs.rmSync(path.join(h.evidenceDir, name))
		fs.symlinkSync(target, path.join(h.evidenceDir, name))

		const second = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "sym" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const targetAfter = fs.readFileSync(target, "utf8")
		expect(second.status).toBe("refused")
		expect(second.reason).toBe("symbolic_link_refused")
		expect(targetAfter).toBe("TARGET\n")
		emitObs("lifecycle-symlink", {
			refused: second.status === "refused",
			reason: String(second.reason),
			targetSurvived: targetAfter === "TARGET\n",
		})
	})

	it("a HARD LINK at the receipt name is refused", async () => {
		const root = initRepo("aa0529c1-hardlink-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "hard" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(publishedOk(first)).toBe(true)
		const name = first.receiptName as string
		const linked = path.join(tempDir("aa0529c1-hardlink-target-"), "linked.json")
		fs.linkSync(path.join(h.evidenceDir, name), linked)

		const second = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "hard" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(second.status).toBe("refused")
		expect(second.reason).toBe("hard_link_refused")
		emitObs("lifecycle-hardlink", {
			refused: second.status === "refused",
			reason: String(second.reason),
		})
	})

	it("an adapter READBACK mismatch is reported as a failure and mints no success", async () => {
		const root = initRepo("aa0529c1-readback-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const lyingAdapter: RepositoryCustodyPublicationHost = {
			// ACT-CLINEMM-AA-05-29-C2: the authorization and containment premise
			// hold; the LYING READBACK is the single fact under test.
			...hostAuthorityDefaults({ grant: fixtureGrant(h) }),
			resolvePublicationRevision: () => 1,
			resolvePublicationAuthority: (decisionEpoch: number) => ({
				sessionId: SESSION_ID,
				taskId: TASK_ID,
				ownerId: SESSION_ID,
				publicationEpoch: 1,
				decisionEpoch,
				valid: true,
				capability: {
					sessionId: SESSION_ID,
					taskId: TASK_ID,
					ownerId: SESSION_ID,
					destinationIncarnation: h.evidenceDir,
					stillLive: () => true,
					commit: async (input) => ({
						kind: "committed",
						name: input.name,
						sizeBytes: input.bytes.byteLength,
						sha256: input.sha256,
						// The readback does NOT reproduce what was written.
						readbackSha256: "0".repeat(64),
						readbackSizeBytes: input.bytes.byteLength,
						duplicate: false,
					}),
				},
			}),
		}

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "readback" },
			TOOL_CONTEXT,
			h.inspection,
			lyingAdapter,
		)
		expect(result.status).toBe("failed")
		expect(result.reason).toBe("readback_mismatch")
		expect(result.receiptName).toBeUndefined()
		emitObs("lifecycle-readback-mismatch", {
			failed: result.status === "failed",
			reason: String(result.reason),
			receiptMinted: result.receiptName !== undefined,
		})
	})
})

// ---------------------------------------------------------------------------
// W2.6 RECEIPT SEMANTICS — host identity, observation time, honest assurance
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 RECEIPT SEMANTICS", () => {
	it("receipt binds host identity + observed subject, and is honestly non-authoritative", async () => {
		const root = initRepo("aa0529c1-semantics-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "sem-1" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const receipt = result.receiptName === undefined ? undefined : readReceipt(h.evidenceDir, result.receiptName)
		const keys = receipt === undefined ? [] : Object.keys(receipt)

		expect(publishedOk(result)).toBe(true)
		expect(receipt?.receiptKind).toBe(REPOSITORY_CUSTODY_RECEIPT_KIND)
		expect(receipt?.assurance).toBe(REPOSITORY_CUSTODY_ASSURANCE)
		expect(typeof receipt?.publicationId).toBe("string")
		expect(typeof receipt?.observationId).toBe("string")
		expect((receipt?.session as { sessionId?: string } | undefined)?.sessionId).toBe(SESSION_ID)
		expect((receipt?.session as { taskId?: string } | undefined)?.taskId).toBe(TASK_ID)
		// The raw repository path is NEVER disclosed in the receipt.
		expect(JSON.stringify(receipt ?? {})).not.toContain(root)
		expect(typeof (receipt?.observation as { hostObservationEpochMs?: number } | undefined)?.hostObservationEpochMs).toBe(
			"number",
		)
		expect(typeof (receipt?.publication as { hostPublicationEpochMs?: number } | undefined)?.hostPublicationEpochMs).toBe(
			"number",
		)
		emitObs("receipt-semantics", {
			published: publishedOk(result),
			receiptKindBound: receipt?.receiptKind === REPOSITORY_CUSTODY_RECEIPT_KIND,
			nonAuthoritativeAssurance: receipt?.assurance === REPOSITORY_CUSTODY_ASSURANCE,
			sessionBound: (receipt?.session as { sessionId?: string } | undefined)?.sessionId === SESSION_ID,
			taskBound: (receipt?.session as { taskId?: string } | undefined)?.taskId === TASK_ID,
			rawPathDisclosed: JSON.stringify(receipt ?? {}).includes(root),
			observedHeadBound: (receipt?.subject as { headSha?: string } | undefined)?.headSha === head,
			hasObservationEpoch:
				typeof (receipt?.observation as { hostObservationEpochMs?: number } | undefined)?.hostObservationEpochMs ===
				"number",
			hasPublicationEpoch:
				typeof (receipt?.publication as { hostPublicationEpochMs?: number } | undefined)?.hostPublicationEpochMs ===
				"number",
			receiptKeyCount: keys.length,
		})
	})

	it("a prior clean observation stays HISTORICAL after a later independent mutation", async () => {
		const root = initRepo("aa0529c1-history-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)

		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "hist-clean" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		// Independent later mutation of the fixture repository.
		fs.writeFileSync(path.join(root, "later.txt"), "later\n", "utf8")
		const porcelainNow = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()
		const receipt = first.receiptName === undefined ? undefined : readReceipt(h.evidenceDir, first.receiptName)
		const subject = receipt?.subject as Record<string, unknown> | undefined

		expect(publishedOk(first)).toBe(true)
		expect(subject?.dirty).toBe(false)
		expect(porcelainNow).not.toBe("")
		emitObs("receipt-historical-clean", {
			published: publishedOk(first),
			persistedDirtyFalse: subject?.dirty === false,
			currentStateDirty: porcelainNow !== "",
		})
	})
})

// ---------------------------------------------------------------------------
// W2.7 CONSERVATION AND BOUNDS — no fallback, no new authority, real tool
// ---------------------------------------------------------------------------
describe("AA-05-29-C1 CONSERVATION", () => {
	it("the registered tool exists with the closed schema and grants no fallback after a denial", async () => {
		const root = initRepo("aa0529c1-conserve-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const tool = createCaptureRepositoryCustodyTool({
			inspectionHost: h.inspection,
			publicationHost: h.publication,
		})
		expect(tool.name).toBe(CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME)

		// Input validation is the closed schema: an extra field is rejected.
		const validVerdict = tool.validateInput?.({ operationId: "conserve-1" } as never)
		const invalidVerdict = tool.validateInput?.({ operationId: "conserve-1", path: "/tmp/x" } as never)

		// A DENIED publication is not retried and does not fall back to a
		// different destination.
		const denied = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "conserve-denied" },
			TOOL_CONTEXT,
			h.inspection,
			{
				// ACT-CLINEMM-AA-05-29-C2: containment holds; NO publication
				// authorization exists at all → the denial is the fact under test.
				...hostAuthorityDefaults({ containment: "supported", grant: undefined }),
				resolvePublicationRevision: () => undefined,
				resolvePublicationAuthority: () => undefined,
			},
		)
		const afterDeny = evidenceEntries(h.evidenceDir)
		expect(validVerdict).toBeUndefined()
		expect(typeof invalidVerdict).toBe("string")
		expect(denied.status).toBe("refused")
		expect(afterDeny).toEqual([])
		emitObs("conservation-tool-closed", {
			toolRegistered: tool.name === CAPTURE_REPOSITORY_CUSTODY_TOOL_NAME,
			validInputAccepted: validVerdict === undefined,
			invalidInputRejected: typeof invalidVerdict === "string",
			deniedNoFallback: afterDeny.length === 0,
		})
	})

	it("the audited fixture repository is unchanged before and after a publication", async () => {
		const root = initRepo("aa0529c1-conserve-repo-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		const head = commitAll(root, "base")
		const beforeStatus = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()
		const beforeEntries = fs.readdirSync(root).sort()
		const h = harnessFor(root)

		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "conserve-repo" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		const afterStatus = gitRun(root, ["status", "--porcelain=v1"]).toString("utf8").trim()
		const afterHead = gitRun(root, ["rev-parse", "HEAD"]).toString("utf8").trim()
		const afterEntries = fs.readdirSync(root).sort()

		expect(publishedOk(result)).toBe(true)
		expect(beforeStatus).toBe("")
		expect(afterStatus).toBe("")
		expect(afterHead).toBe(head)
		expect(afterEntries).toEqual(beforeEntries)
		emitObs("conservation-repo-unchanged", {
			published: publishedOk(result),
			statusBeforeEmpty: beforeStatus === "",
			statusAfterEmpty: afterStatus === "",
			headUnchanged: afterHead === head,
			entriesUnchanged: JSON.stringify(afterEntries) === JSON.stringify(beforeEntries),
		})
	})

	it("the per-incarnation publication budget refuses at the documented bound", async () => {
		const root = initRepo("aa0529c1-bounds-")
		fs.writeFileSync(path.join(root, "keep.txt"), "keep\n", "utf8")
		commitAll(root, "base")
		const h = harnessFor(root)
		const first = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "bounds-0" },
			TOOL_CONTEXT,
			h.inspection,
			h.publication,
		)
		expect(publishedOk(first)).toBe(true)
		expect(first.sizeBytes as number).toBeLessThanOrEqual(REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES)

		let refusedAtLimit = false
		let lastReason = ""
		for (let i = 1; i <= 40; i++) {
			const next = await runCaptureRepositoryCustodyToolRequest(
				{ operationId: `bounds-${i}` },
				TOOL_CONTEXT,
				h.inspection,
				h.publication,
			)
			if (next.status === "refused") {
				refusedAtLimit = true
				lastReason = String(next.reason)
				break
			}
		}
		emitObs("conservation-bounds", {
			receiptBounded: (first.sizeBytes as number) <= REPOSITORY_CUSTODY_MAX_RECEIPT_BYTES,
			refusedAtLimit,
			reason: lastReason,
			budgetedArtifacts: evidenceEntries(h.evidenceDir).length,
		})
		expect(refusedAtLimit).toBe(true)
		expect(lastReason).toBe("capacity_exceeded")
	})
})
