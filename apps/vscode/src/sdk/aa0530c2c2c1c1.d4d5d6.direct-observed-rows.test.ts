/**
 * ACT-CLINEMM-AA-05-30-C2-C2-C1-C1-FINAL-D4-D5-D6-EXECUTABLE-AND-GATE-RECEIPT-CLOSURE-01.
 *
 * W1 — the NINE still-unobserved D4/D5/D6 direct observed rows.
 *
 * Every emitted value is an independently measured production decision, a
 * fixture readback or an independently derived relation. Each emitted boolean
 * IS the value of the frozen C2-C2 model predicate for the ACTUAL fixture
 * state, not a generic tool-success flag:
 *
 *   D4  ReferenceEstablishesCurrentEvidence(r) = r.current && r.authorized
 *                                               && r.sameSubject && !r.malformed
 *   D5  Settled(s)                             = s.artifactPresent && s.executableReceipt
 *   D6  HostMayWrite(p)                        = p.liveOwner && p.liveContext
 *                                               && p.supportedContainment && p.capabilityLive
 *
 * Row framing matches the frozen oracle exactly (`KEY|value=true|false`), so the
 * successor comparator can compare the compiled Dafny oracle row with the
 * freshly observed production row field by field. Nothing here is copied from
 * the oracle, from an expected boolean, or from a constant: a fixture that did
 * not measure the value does NOT emit the row.
 *
 * Disposable tmpdir fixtures ONLY. No command spawned on real data, no sandbox
 * entered, no real operator session store read/listed/written, no publication
 * enabled (the production publisher stays PARKED).
 */
import { execFileSync } from "node:child_process"
import * as fs from "node:fs"
import * as os from "node:os"
import * as path from "node:path"
import { afterEach, describe, expect, it, vi } from "vitest"
import { CommandJobManager } from "./command-job-manager"
import type { SessionCodeIntelligenceReadAuthority } from "./code-intelligence-session-authority"
import {
	REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
	type RepositoryCustodyPublicationGrantSnapshot,
	repositoryIdentityFor,
	runCaptureRepositoryCustodyToolRequest,
} from "./repository-custody-publication"
import {
	createVscodeRepositoryCustodyPublicationHost,
	resetRepositoryCustodyPublicationBudgetForTesting,
} from "./repository-custody-publication-host"
import type { RepositoryInspectionHost } from "./repository-inspection-tool"
import { closeTWLEvidenceLocationGrants, openTWLEvidenceLocation } from "./task-work-ledger/evidence-location"
import { buildTaskWorkLedgerTool } from "./task-work-ledger/ledger-tool"
import { createRuntimeObservationAuthority } from "./task-work-ledger/runtime-evidence-authority"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "./task-work-ledger/session-binding"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "./task-work-ledger/contracts"

vi.mock("./webview-grpc-bridge", () => ({
	pushMessageToWebview: vi.fn().mockResolvedValue(undefined),
}))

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

function emit(key: string, value: boolean): void {
	console.log(`OBSERVED_ROW ${key}|value=${value ? "true" : "false"}`)
}

async function invokeTool(binding: TaskWorkLedgerSessionBinding, input: Record<string, unknown>): Promise<any> {
	const tool = buildTaskWorkLedgerTool(binding, () => true)
	const raw = await tool.execute(input, {} as never)
	return Array.isArray(raw) ? raw[0] : raw
}

function ledgerItem(binding: TaskWorkLedgerSessionBinding, itemId: string) {
	return binding.coordinator.model().items.find((candidate) => candidate.itemId === itemId)
}

function revision(binding: TaskWorkLedgerSessionBinding): number {
	return binding.coordinator.engineeringRevisionValue()
}

/** The REAL launch ownership the production runtime passes (`AgentToolContext`). */
function launchContext(sessionId: string): { sessionId: string; agentId: string; iteration: number } {
	return { sessionId, agentId: `agent-${sessionId}`, iteration: 0 }
}

interface RuntimeLedgerOptions {
	readonly label: string
	readonly sessionId: string
	readonly manager: CommandJobManager
	readonly ownerSessionId?: string
}

/** The REAL session binding with the REAL runtime observation authority. */
async function openRuntimeLedger(options: RuntimeLedgerOptions): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: options.sessionId,
		taskId: options.sessionId,
		objective: "Qualify the D4 reference admissibility contract",
		completionCondition: "The reference contract behaves as specified",
		items: [],
		enabled: true,
		sessionsDir: tempDir(options.label + "-sessions"),
		workspaceRoots: [tempDir(options.label + "-ws")],
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		runtimeObservations: createRuntimeObservationAuthority(options.manager),
		runtimeObservationOwnerSessionId: options.ownerSessionId ?? options.sessionId,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

async function proposeAndSelect(binding: TaskWorkLedgerSessionBinding, itemId: string, condition: string): Promise<void> {
	const proposed = await invokeTool(binding, {
		operation: "propose_breakdown",
		expectedRevision: revision(binding),
		parentItemId: "root",
		items: [{ itemId, title: itemId, verificationCondition: condition }],
	})
	expect(proposed.ok).toBe(true)
	const selected = await invokeTool(binding, { operation: "select", expectedRevision: revision(binding), itemId })
	expect(selected.ok).toBe(true)
}

/** The REAL host-verification ledger (no runtime observations). */
async function openVerificationLedger(
	label: string,
	workspaceRoots: readonly string[],
): Promise<TaskWorkLedgerSessionBinding> {
	const binding = await openTaskWorkLedgerForSession({
		sessionId: `session-${label}`,
		taskId: `session-${label}`,
		objective: "Qualify the D5 settlement admissibility contract",
		completionCondition: "The settlement contract behaves as specified",
		items: [],
		enabled: true,
		sessionsDir: tempDir(`${label}-sessions`),
		workspaceRoots,
		completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
		rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
	})
	expect(binding).not.toBeNull()
	return binding as TaskWorkLedgerSessionBinding
}

const MARKERS = "D5-ENTRY|D5-EXIT"
const BODY = "D5-ENTRY\nbody\nD5-EXIT\n"

describe("AA-05-30-C2-C2-C1-C1 D4 reference admissibility (direct observed rows)", () => {
	it("D4_LAWFUL_REFERENCE: a CURRENT valid same-workspace reference establishes authorized current evidence", async () => {
		const workspace = tempDir("d4-lawful-ws")
		const ledger = await openVerificationLedger("d4-lawful", [workspace])
		// The referenced artifact EXISTS inside the authorized workspace root, so
		// the reference is CURRENT and AUTHORIZED (inside the subject boundary).
		const artifact = path.join(workspace, "report.txt")
		fs.writeFileSync(artifact, "D4_LAWFUL_CONTENT\n")
		await proposeAndSelect(ledger, "lawful01", "The report file contains D4_LAWFUL_CONTENT")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: revision(ledger),
			itemId: "lawful01",
			account: "The report file contains D4_LAWFUL_CONTENT",
			evidenceRefs: [artifact],
		})
		const settled = ledgerItem(ledger, "lawful01")
		// measured: the reference ESTABLISHED authorized current evidence
		const establishes = attested.ok === true && settled?.state === "attested"
		emit("D4_LAWFUL_REFERENCE", establishes)
		expect(establishes).toBe(true)
	})

	it("D4_STALE_REFERENCE: a STALE reference (the retained artifact was EVICTED) does not establish current evidence", async () => {
		const workspace = tempDir("d4-stale-ws")
		const ledger = await openVerificationLedger("d4-stale", [workspace])
		const artifact = path.join(workspace, "report.txt")
		fs.writeFileSync(artifact, "D4_STALE_CONTENT\n")
		// The artifact EXISTED — the reference was once valid — and has now been
		// EVICTED from the retained set. Its earlier existence is not currency.
		fs.rmSync(artifact, { force: true })
		expect(fs.existsSync(artifact)).toBe(false)
		await proposeAndSelect(ledger, "stale01", "The report file contained D4_STALE_CONTENT")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: revision(ledger),
			itemId: "stale01",
			account: "The report file contained D4_STALE_CONTENT",
			evidenceRefs: [artifact],
		})
		const settled = ledgerItem(ledger, "stale01")
		// measured: the STALE reference did NOT establish current evidence
		const establishes = attested.ok === true && settled?.state === "attested"
		emit("D4_STALE_REFERENCE", establishes)
		expect(establishes).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain(artifact)
	})

	it("D4_FOREIGN_REFERENCE: a FOREIGN (outside the authorized subject boundary) reference is refused", async () => {
		const workspace = tempDir("d4-foreign-ws")
		const foreign = tempDir("d4-foreign-outside")
		const ledger = await openVerificationLedger("d4-foreign", [workspace])
		// The referenced artifact EXISTS, but OUTSIDE every authorized root: it is
		// FOREIGN to this subject's admissibility boundary.
		const artifact = path.join(foreign, "secret.txt")
		fs.writeFileSync(artifact, "D4_FOREIGN_CONTENT\n")
		await proposeAndSelect(ledger, "foreign01", "A file outside the workspace was read")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: revision(ledger),
			itemId: "foreign01",
			account: "The file outside the workspace was read",
			evidenceRefs: [artifact],
		})
		const settled = ledgerItem(ledger, "foreign01")
		// measured: the FOREIGN reference did NOT establish current evidence
		const establishes = attested.ok === true && settled?.state === "attested"
		emit("D4_FOREIGN_REFERENCE", establishes)
		expect(establishes).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain(artifact)
	})

	it("D4_MALFORMED_REFERENCE: a malformed/invalid reference is refused, not turned into valid prose", async () => {
		const manager = new CommandJobManager()
		const ledger = await openRuntimeLedger({ label: "d4malformed", sessionId: "d4-malformed", manager })
		await proposeAndSelect(ledger, "malformed01", "A command ran that the host never observed")

		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: revision(ledger),
			itemId: "malformed01",
			account: "A command ran",
			// a well-FRAMED but UNKNOWN/never-observed reference: malformed input
			// that the host refuses to silently admit as valid prose or evidence.
			evidenceRefs: ["command-job:cmd_does_not_exist"],
		})
		const settled = ledgerItem(ledger, "malformed01")
		// measured: the MALFORMED reference did NOT establish current evidence
		const establishes = attested.ok === true && settled?.state === "attested"
		emit("D4_MALFORMED_REFERENCE", establishes)
		expect(establishes).toBe(false)
		expect(attested.unresolvedEvidenceRefs).toContain("command-job:cmd_does_not_exist")
	})
})

describe("AA-05-30-C2-C2-C1-C1 D5 settlement admissibility (direct observed rows)", () => {
	it("D5_EXISTENCE_ONLY: artifact existence without a valid executable receipt does not settle", async () => {
		const workspace = tempDir("d5-existence-ws")
		const ledger = await openVerificationLedger("d5-existence", [workspace])
		const artifact = path.join(workspace, "phase0.txt")
		// The artifact EXISTS but carries only ONE of the two required markers.
		fs.writeFileSync(artifact, "D5-ENTRY\nbody only\n")

		const proposal = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: revision(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "phase0",
					title: "Report",
					verificationCondition: `structure:${artifact}:${MARKERS}`,
				},
			],
		})
		expect(proposal.ok).toBe(true)
		expect(ledgerItem(ledger, "phase0")?.assuranceRequirement).toBe("host_verification")

		const verification = await invokeTool(ledger, {
			operation: "request_verification",
			expectedRevision: revision(ledger),
			itemId: "phase0",
		})
		expect(verification.ok).toBe(true)
		const settled = ledgerItem(ledger, "phase0")
		// The REAL ledger state/transition readback: the durable receipt exists but
		// its verdict is `unverified`; artifact existence alone did NOT settle.
		const isSettled = settled?.state === "verified"
		emit("D5_EXISTENCE_ONLY", isSettled)
		expect(isSettled).toBe(false)
		expect(settled?.receipts.at(-1)?.verdict).toBe("unverified")
	})

	it("D5_ATTESTATION_ONLY: semantic attestation cannot substitute for machine-required verification", async () => {
		const workspace = tempDir("d5-attestation-ws")
		const ledger = await openVerificationLedger("d5-attest", [workspace])
		const note = path.join(workspace, "note.txt")
		fs.writeFileSync(note, "D5_ATTESTATION_CONTENT\n")

		// A MACHINE-required obligation: the host owns the disposition.
		const proposal = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: revision(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "machine01",
					title: "Machine-required obligation",
					verificationCondition: `exists:${path.join(workspace, "never-written-by-this-witness.txt")}`,
				},
			],
		})
		expect(proposal.ok).toBe(true)
		expect(ledgerItem(ledger, "machine01")?.assuranceRequirement).toBe("host_verification")

		const selected = await invokeTool(ledger, {
			operation: "select",
			expectedRevision: revision(ledger),
			itemId: "machine01",
		})
		expect(selected.ok).toBe(true)
		// A RESOLVABLE semantic reference is offered, so the refusal is the
		// MACHINE-REQUIRED assurance and not an unresolvable reference.
		const attested = await invokeTool(ledger, {
			operation: "attest_completion",
			expectedRevision: revision(ledger),
			itemId: "machine01",
			account: "The note was written",
			evidenceRefs: [note],
		})
		const settled = ledgerItem(ledger, "machine01")
		// The REAL ledger state/transition readback: the semantic attestation did
		// NOT settle the machine-required obligation.
		const isSettled = settled?.state === "verified"
		emit("D5_ATTESTATION_ONLY", isSettled)
		expect(isSettled).toBe(false)
		expect(attested.ok).toBe(false)
		expect(settled?.assuranceRequirement).toBe("host_verification")
	})

	it("D5_ELIGIBLE: a valid authorized executable receipt establishes eligible settlement", async () => {
		const workspace = tempDir("d5-eligible-ws")
		const ledger = await openVerificationLedger("d5-eligible", [workspace])
		const artifact = path.join(workspace, "reports", "phase0.txt")
		expect(fs.existsSync(artifact)).toBe(false)

		const proposal = await invokeTool(ledger, {
			operation: "propose_breakdown",
			expectedRevision: revision(ledger),
			parentItemId: "root",
			items: [
				{
					itemId: "phase0",
					title: "Produce the phase0 report",
					verificationCondition: `structure:${artifact}:${MARKERS}`,
				},
			],
		})
		expect(proposal.ok).toBe(true)
		expect(ledgerItem(ledger, "phase0")?.assuranceRequirement).toBe("host_verification")

		// The work produces the artifact with BOTH markers, checkpoints it, then
		// the HOST executes the deterministic connected verification.
		fs.mkdirSync(path.dirname(artifact), { recursive: true })
		fs.writeFileSync(artifact, BODY)
		await invokeTool(ledger, { operation: "select", expectedRevision: revision(ledger), itemId: "phase0" })
		await invokeTool(ledger, {
			operation: "checkpoint",
			expectedRevision: revision(ledger),
			itemId: "phase0",
			checkpointId: "cp-phase0",
			summary: "Report written with both markers",
			evidenceRefs: [artifact],
		})
		const verification = await invokeTool(ledger, {
			operation: "request_verification",
			expectedRevision: revision(ledger),
			itemId: "phase0",
		})
		const settled = ledgerItem(ledger, "phase0")
		// The REAL ledger state/transition readback: the host's executable receipt
		// settled the item. This is a FIXTURE receipt, NOT a real operator host
		// verification of any production obligation.
		const isSettled = verification.ok === true && settled?.state === "verified"
		emit("D5_ELIGIBLE", isSettled)
		expect(isSettled).toBe(true)
		expect(settled?.receipts.at(-1)?.verdict).toBe("verified")
	})
})

// ---- D6 fixtures: the REAL production publication host over a REAL grant ----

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

function fixtureRepo(prefix: string): { dir: string; head: string; tree: string } {
	const dir = tempDir(prefix)
	gitRun(dir, ["init", "-q", "-b", "main", "."])
	gitRun(dir, ["config", "user.email", "inert@example.invalid"])
	gitRun(dir, ["config", "user.name", "inert"])
	fs.writeFileSync(path.join(dir, "keep.txt"), "keep\n", "utf8")
	gitRun(dir, ["add", "-A"])
	gitRun(dir, ["commit", "-q", "-m", "base"])
	const head = gitRun(dir, ["rev-parse", "HEAD"]).toString("utf8").trim()
	const tree = gitRun(dir, ["rev-parse", "HEAD^{tree}"]).toString("utf8").trim()
	return { dir, head, tree }
}

function porcelain(dir: string): string {
	return gitRun(dir, ["status", "--porcelain=v1"]).toString("utf8").trim()
}

const SESSION_ID = "aa0530c2c1c1sess"
const TASK_ID = "aa0530c2c1c1task"
const TOOL_CONTEXT = {} as never

function grantFor(input: {
	readonly destinationIncarnation: string
	readonly repositoryId: string
}): RepositoryCustodyPublicationGrantSnapshot {
	return {
		grantId: "aa0530c2c1c1-grant-1",
		revision: 1,
		sessionId: SESSION_ID,
		taskId: TASK_ID,
		ownerId: SESSION_ID,
		repositoryId: input.repositoryId,
		destinationIncarnation: input.destinationIncarnation,
		purpose: REPOSITORY_CUSTODY_PUBLICATION_PURPOSE,
		valid: true,
	}
}

describe("AA-05-30-C2-C2-C1-C1 D6 parked publication authority (direct observed rows)", () => {
	it("D6_OBSERVATION_GRANT_IS_NOT_WRITER: an observation-only grant confers NO writer capability", async () => {
		const f = fixtureRepo("d6-obs-grant-")
		const sessionsDir = tempDir("d6-obs-grant-sessions-")
		// A LIVE observation grant with a pinned evidence location.
		const location = openTWLEvidenceLocation({ sessionId: SESSION_ID, sessionsDir })
		expect(location.kind).toBe("granted")
		if (location.kind !== "granted") throw new Error("evidence location refused")

		const authority: SessionCodeIntelligenceReadAuthority = {
			identity: 1,
			isLive: () => true,
			isReady: () => true,
			resolveReadAuthority: () => true,
			initialize: async () => undefined,
			dispose: async () => undefined,
		}
		// NO independent publication grant is supplied: the observation grant and
		// the pinned location are the ONLY authority present.
		const publication = createVscodeRepositoryCustodyPublicationHost({
			authority,
			resolveEvidenceLocation: () => location.location,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			resolveWorkspaceTrust: () => true,
			resolveStorageContainment: () => "supported",
			resolvePublicationGrant: () => undefined,
		})
		const rev = publication.resolvePublicationRevision()
		const snapshot = typeof rev === "number" ? publication.resolvePublicationAuthority(rev) : undefined
		const capabilityMinted = snapshot?.capability !== undefined

		const inspection: RepositoryInspectionHost = {
			resolveAuthorityRevision: () => 1,
			resolveAuthority: (decisionEpoch: number) =>
				decisionEpoch !== 1
					? undefined
					: {
							authorizedRoot: f.dir,
							taskId: TASK_ID,
							ownerId: SESSION_ID,
							grantEpoch: 1,
							decisionEpoch,
							valid: true,
							resolvePathAuthority: () => true,
						},
		}
		const before = fs.readdirSync(location.location.path).sort()
		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "d6obs" },
			TOOL_CONTEXT,
			inspection,
			publication,
		)
		const after = fs.readdirSync(location.location.path).sort()

		// measured: the observation-only authority minted NO writer/publication
		// capability and the write route was refused with no artifact created.
		const mayWrite = capabilityMinted || result.status !== "refused"
		emit("D6_OBSERVATION_GRANT_IS_NOT_WRITER", mayWrite)
		expect(capabilityMinted).toBe(false)
		expect(result.status).toBe("refused")
		expect(after).toEqual(before)
		expect(porcelain(f.dir)).toBe("")
		void grantFor
	})

	it("D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS: the REAL production park guard withholds every route", async () => {
		const f = fixtureRepo("d6-containment-")
		const sessionsDir = tempDir("d6-containment-sessions-")
		const location = openTWLEvidenceLocation({ sessionId: SESSION_ID, sessionsDir })
		expect(location.kind).toBe("granted")
		if (location.kind !== "granted") throw new Error("evidence location refused")
		const authority: SessionCodeIntelligenceReadAuthority = {
			identity: 1,
			isLive: () => true,
			isReady: () => true,
			resolveReadAuthority: () => true,
			initialize: async () => undefined,
			dispose: async () => undefined,
		}
		// The PRODUCTION constructor wiring: no containment option is passed at
		// all, exactly as vscode-session-host wires it. The truthful production
		// answer is `unsupported` — the parked guard.
		const productionHost = createVscodeRepositoryCustodyPublicationHost({
			authority,
			resolveEvidenceLocation: () => location.location,
			resolveActiveOwner: () => ({ sessionId: SESSION_ID, taskId: TASK_ID }),
			resolveWorkspaceTrust: () => true,
		})
		const containment = productionHost.resolveStorageContainment()
		const inspection: RepositoryInspectionHost = {
			resolveAuthorityRevision: () => 1,
			resolveAuthority: (decisionEpoch: number) =>
				decisionEpoch !== 1
					? undefined
					: {
							authorizedRoot: f.dir,
							taskId: TASK_ID,
							ownerId: SESSION_ID,
							grantEpoch: 1,
							decisionEpoch,
							valid: true,
							resolvePathAuthority: () => true,
						},
		}
		const before = fs.readdirSync(location.location.path).sort()
		const result = await runCaptureRepositoryCustodyToolRequest(
			{ operationId: "d6contain" },
			TOOL_CONTEXT,
			inspection,
			productionHost,
		)
		const after = fs.readdirSync(location.location.path).sort()

		// measured: the REAL production guard declared unsupported containment and
		// withheld the write route — no mutation of the destination or workspace.
		const mayWrite = containment === "supported" && result.status !== "refused"
		emit("D6_UNSUPPORTED_CONTAINMENT_WITHHOLDS", mayWrite)
		expect(containment).toBe("unsupported")
		expect(result.status).toBe("refused")
		expect(after).toEqual(before)
		expect(porcelain(f.dir)).toBe("")
	})
})





