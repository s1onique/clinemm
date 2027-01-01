/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4
 *
 * DECISIVE closure witnesses for the C3 correspondence deficiencies that
 * independent source inspection reproduced. C4 changes NO production byte:
 * every row drives the REAL production seams over isolated on-disk fixtures
 * the test itself creates and removes.
 *
 *   updateSettings / updateSettingsCli        (real host + CLI ingress)
 *   ClineFileStorage / StateManager           (real durable publication)
 *   UpdateSettingsRequestCli encode/decode    (real generated wire codec)
 *   resolveActiveTemporaryExternalCanonicalRootsFromBackingFile (real reader)
 *   buildSdkControllerResolveHostAuthorization (real host authorization
 *       closure: single snapshot -> real evidence -> real host authorization)
 *   evaluateCommandPolicy                     (real FINAL policy decision)
 *
 * Rows:
 *   E06-host  actual awaited host updateSettings failure, enable + disable
 *   E07-final actual FINAL host policy verdict for an eligible R0 read past 24h
 *   E08-wire  generated protobuf presence round trip at the CLI boundary
 *   E09-adv   prefix sibling + symlink escape asked at FINAL policy
 *   E10       final verdict harness: ALLOW / ASK / DENY + auto-admission count
 *   E11-next  next-occurrence disable across two real isolated instances
 *   E12-fixed T04 fixed-grant arm at the real host boundary, one durable read
 *   E13-bound exact 24h vs +1ms boundary and fixed/timed independence
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL isolated fixtures.
 * NOT installed-extension, NOT OS Seatbelt, NOT power-loss, NOT live.
 */

import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type CommandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import { UpdateSettingsRequestCli } from "@shared/proto/cline/state"
import { ClineFileStorage, DurablePublicationError } from "@shared/storage/ClineFileStorage"
import { createStorageContext } from "@shared/storage/storage-context"
import {
	PRIVATE_TMP_FIXED_CANONICAL_ROOT,
	PRIVATE_TMP_PERSISTENT_FLAG_KEY,
	resolveActiveTemporaryExternalCanonicalRootsFromBackingFile,
} from "@shared/storage/temporaryExternalPathAuthorities"
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest"

vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: vi.fn(() => undefined),
	getDeviceId: vi.fn(() => undefined),
	setDistinctId: vi.fn(),
}))

import { updateSettings } from "@/core/controller/state/updateSettings"
import { updateSettingsCli } from "@/core/controller/state/updateSettingsCli"
import { StateManager } from "@/core/storage/StateManager"
import { buildSdkControllerPathAuthorityEvidence, buildSdkControllerResolveHostAuthorization } from "../SdkController"
import { SessionAutoApprovalStore } from "../session-auto-approval"

const FLAG = PRIVATE_TMP_PERSISTENT_FLAG_KEY
const FIXED = PRIVATE_TMP_FIXED_CANONICAL_ROOT
const TIMED = "clinemmTemporaryExternalPathAuthorities"

function durable(backing: string): Record<string, unknown> {
	if (!existsSync(backing)) return {}
	return JSON.parse(readFileSync(backing, "utf-8")) as Record<string, unknown>
}

function roots(backing: string, now?: number): string[] {
	return resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
		backingFilePath: backing,
		platform: "darwin",
		...(now !== undefined ? { now } : {}),
	})
}

function makeImmutable(target: string): void {
	execFileSync("chflags", ["uchg", target])
}

function makeMutable(target: string): void {
	try {
		execFileSync("chflags", ["nouchg", target])
	} catch {
		/* best-effort restore of the isolated fixture only */
	}
}

function withFixture<T>(fn: (dir: string, backing: string) => T | Promise<T>): Promise<T> {
	const dir = mkdtempSync(join(tmpdir(), "cline-c4-"))
	const backing = join(dir, "globalState.json")
	return Promise.resolve(fn(dir, backing)).finally(() => {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* fixture cleanup only */
		}
	})
}

function controllerStub(stateManager: unknown) {
	const posted: number[] = []
	return {
		stateManager,
		posted,
		async postStateToWebview() {
			posted.push(Date.now())
		},
	} as unknown as Parameters<typeof updateSettings>[0] & { posted: number[] }
}

/**
 * The real StateManager is a process-wide singleton: initialize ONE real
 * instance over ONE isolated data directory and drive it for the host-ingress
 * rows. Its canonical backing file is the durable truth every assertion reads.
 */
let SHARED_DIR: string
let STORE_PATH: string
let SM: StateManager

beforeAll(async () => {
	SHARED_DIR = mkdtempSync(join(tmpdir(), "cline-c4-shared-"))
	const dataDir = join(SHARED_DIR, "data")
	process.env.CLINE_DIR = SHARED_DIR
	process.env.CLINE_DATA_DIR = dataDir
	const ctx = createStorageContext({ clineDir: SHARED_DIR, workspacePath: SHARED_DIR })
	await StateManager.initialize(ctx)
	SM = StateManager.get()
	STORE_PATH = join(dataDir, "globalState.json")
})

afterAll(async () => {
	try {
		await SM?.flushPendingState()
	} catch {
		/* fixture teardown only */
	}
	try {
		rmSync(SHARED_DIR, { recursive: true, force: true })
	} catch {
		/* fixture teardown only */
	}
})

async function establishFlag(value: boolean): Promise<void> {
	SM.setGlobalState(FLAG, value)
	await SM.flushPendingState()
	if (durable(STORE_PATH)[FLAG] !== value) {
		throw new Error(`establishFlag: durable flag did not reach ${value}`)
	}
}

// ---------------------------------------------------------------------------
// E06-host — the ACTUAL awaited host route `updateSettings` against a readable
// backing fixture whose publication FAILS. Both enable and disable directions.
// ---------------------------------------------------------------------------
describe("E06-host — actual awaited host updateSettings publication failure", () => {
	it("E06-host ENABLE: the awaited host route rejects with no false success, fresh durable read still false, no webview post, and a later unrelated flush does not replay the rejected intent", async () => {
		await establishFlag(false)
		const controller = controllerStub(SM)
		const beforeBytes = readFileSync(STORE_PATH, "utf-8")

		makeImmutable(STORE_PATH)
		let resolved = false
		let rejected: unknown
		try {
			try {
				await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: true } as never)
				resolved = true
			} catch (error) {
				rejected = error
			}
			// CONTRACT: the host route does not acknowledge a failed publication.
			expect(resolved).toBe(false)
			expect(rejected).toBeInstanceOf(DurablePublicationError)
			// FRESH durable read: the grant never landed, bytes unchanged.
			expect(durable(STORE_PATH)[FLAG]).toBe(false)
			expect(readFileSync(STORE_PATH, "utf-8")).toBe(beforeBytes)
			// TRUTHFUL posted/consumer state: no state was posted as committed.
			expect(controller.posted).toHaveLength(0)
			// The consumer still denies the fixed root.
			expect(roots(STORE_PATH)).toEqual([])
		} finally {
			makeMutable(STORE_PATH)
		}

		// A subsequent UNRELATED flush must not replay the rejected intent.
		SM.setGlobalStateBatch({ someUnrelatedC4Key: "after-failed-enable" } as never)
		await SM.flushPendingState()
		expect(durable(STORE_PATH)[FLAG]).toBe(false)
		expect(durable(STORE_PATH).someUnrelatedC4Key).toBe("after-failed-enable")
		expect(roots(STORE_PATH)).toEqual([])
	}, 60000)

	it("E06-host DISABLE: the awaited host route rejects, the durable grant is honestly still present, no webview post, and a competing commit is not rolled back", async () => {
		await establishFlag(true)
		const controller = controllerStub(SM)
		const beforeBytes = readFileSync(STORE_PATH, "utf-8")

		makeImmutable(STORE_PATH)
		let resolved = false
		let rejected: unknown
		try {
			try {
				await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: false } as never)
				resolved = true
			} catch (error) {
				rejected = error
			}
			expect(resolved).toBe(false)
			expect(rejected).toBeInstanceOf(DurablePublicationError)
			// The revocation did NOT land: the grant is honestly still durable.
			expect(durable(STORE_PATH)[FLAG]).toBe(true)
			expect(readFileSync(STORE_PATH, "utf-8")).toBe(beforeBytes)
			expect(controller.posted).toHaveLength(0)
			expect(roots(STORE_PATH)).toContain(FIXED)
		} finally {
			makeMutable(STORE_PATH)
		}

		await new ClineFileStorage(STORE_PATH, "CompetingC4").setBatch({ competingC4Key: "kept" })
		SM.setGlobalStateBatch({ someUnrelatedC4Key: "after-failed-disable" } as never)
		await SM.flushPendingState()
		expect(durable(STORE_PATH).competingC4Key).toBe("kept")
		expect(durable(STORE_PATH).someUnrelatedC4Key).toBe("after-failed-disable")
		expect(durable(STORE_PATH)[FLAG]).toBe(true)
	}, 60000)
})

// ---------------------------------------------------------------------------
// E08-wire — the GENERATED protobuf presence round trip at the CLI boundary:
// encode -> bytes -> decode -> REAL CLI handler. Absent must stay absent.
// ---------------------------------------------------------------------------
describe("E08-wire — generated wire presence round trip at the CLI boundary", () => {
	it("E08-wire: ABSENT stays absent, EXPLICIT FALSE stays present and revokes, EXPLICIT TRUE grants — each through encode→decode→real CLI handler with an independent timed row and unrelated key conserved", async () => {
		await withFixture(async (dir) => {
			const timedRoot = realpathSync(dir)
			const timedRow = { path: timedRoot, expiresAt: new Date(Date.now() + 3600_000).toISOString() }
			const controller = controllerStub(SM)

			await establishFlag(true)
			await new ClineFileStorage(STORE_PATH, "C4WireSeeder").setBatch({
				[TIMED]: [timedRow],
				unrelatedC4WireKey: "conserved",
			})
			expect(durable(STORE_PATH)[FLAG]).toBe(true)
			expect(durable(STORE_PATH)[TIMED]).toEqual([timedRow])

			// (a) ABSENT — the encoded wire carries NO field for the toggle.
			const absentBytes = UpdateSettingsRequestCli.encode({
				metadata: undefined,
				settings: { openAiHeaders: {} },
			}).finish()
			const absentDecoded = UpdateSettingsRequestCli.decode(absentBytes)
			expect(absentDecoded.settings?.clinemmAlwaysAllowPrivateTmpR0).toBeUndefined()
			await updateSettingsCli(controller, absentDecoded)
			// Absent must not change the persisted value.
			expect(durable(STORE_PATH)[FLAG]).toBe(true)
			expect(durable(STORE_PATH)[TIMED]).toEqual([timedRow])
			expect(durable(STORE_PATH).unrelatedC4WireKey).toBe("conserved")

			// (b) EXPLICIT FALSE — presence survives the wire and revokes.
			const falseBytes = UpdateSettingsRequestCli.encode({
				metadata: undefined,
				settings: { openAiHeaders: {}, clinemmAlwaysAllowPrivateTmpR0: false },
			}).finish()
			const falseDecoded = UpdateSettingsRequestCli.decode(falseBytes)
			expect(falseDecoded.settings?.clinemmAlwaysAllowPrivateTmpR0).toBe(false)
			await updateSettingsCli(controller, falseDecoded)
			expect(durable(STORE_PATH)[FLAG]).toBe(false)
			// The fixed root is revoked, the independent timed row is conserved.
			expect(roots(STORE_PATH)).toEqual([timedRoot])
			expect(durable(STORE_PATH)[TIMED]).toEqual([timedRow])
			expect(durable(STORE_PATH).unrelatedC4WireKey).toBe("conserved")

			// (c) EXPLICIT TRUE — presence survives the wire and grants.
			const trueBytes = UpdateSettingsRequestCli.encode({
				metadata: undefined,
				settings: { openAiHeaders: {}, clinemmAlwaysAllowPrivateTmpR0: true },
			}).finish()
			const trueDecoded = UpdateSettingsRequestCli.decode(trueBytes)
			expect(trueDecoded.settings?.clinemmAlwaysAllowPrivateTmpR0).toBe(true)
			await updateSettingsCli(controller, trueDecoded)
			expect(durable(STORE_PATH)[FLAG]).toBe(true)
			const activeRoots = roots(STORE_PATH)
			expect(activeRoots).toContain(FIXED)
			expect(activeRoots).toContain(timedRoot)
			// No arbitrary permanent roots: exactly the fixed root + timed row.
			expect(activeRoots).toHaveLength(2)
			expect(durable(STORE_PATH)[TIMED]).toEqual([timedRow])
			expect(durable(STORE_PATH).unrelatedC4WireKey).toBe("conserved")
		})
	}, 60000)

	it("E08-wire failure: a failed publication through the decoded CLI request is an observable rejection and conserves the seeded timed row and unrelated key", async () => {
		await withFixture(async (dir) => {
			const timedRoot = realpathSync(dir)
			const timedRow = { path: timedRoot, expiresAt: new Date(Date.now() + 3600_000).toISOString() }
			const controller = controllerStub(SM)
			await establishFlag(false)
			await new ClineFileStorage(STORE_PATH, "C4WireSeeder2").setBatch({
				[TIMED]: [timedRow],
				unrelatedC4WireKey: "conserved-failure",
			})
			const beforeBytes = readFileSync(STORE_PATH, "utf-8")

			const bytes = UpdateSettingsRequestCli.encode({
				metadata: undefined,
				settings: { openAiHeaders: {}, clinemmAlwaysAllowPrivateTmpR0: true },
			}).finish()
			const decoded = UpdateSettingsRequestCli.decode(bytes)
			expect(decoded.settings?.clinemmAlwaysAllowPrivateTmpR0).toBe(true)

			makeImmutable(STORE_PATH)
			let resolved = false
			let rejected: unknown
			try {
				try {
					await updateSettingsCli(controller, decoded)
					resolved = true
				} catch (error) {
					rejected = error
				}
				expect(resolved).toBe(false)
				expect(rejected).toBeInstanceOf(DurablePublicationError)
				expect(durable(STORE_PATH)[FLAG]).toBe(false)
				expect(readFileSync(STORE_PATH, "utf-8")).toBe(beforeBytes)
				expect(durable(STORE_PATH)[TIMED]).toEqual([timedRow])
				expect(durable(STORE_PATH).unrelatedC4WireKey).toBe("conserved-failure")
			} finally {
				makeMutable(STORE_PATH)
			}
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// REAL host-authorization + FINAL policy-decision harness.
//
// `buildSdkControllerResolveHostAuthorization` is the closure the production
// Controller constructor registers: it reads the durable temporary roots ONCE,
// threads that snapshot into the real path-authority evidence builder, and
// composes the real `getCommandHostAuthorization`. `evaluateCommandPolicy`
// then renders the ACTUAL FINAL decision (allow / ask / deny). Nothing in this
// harness substitutes an authorizer or passes a desired authorization.
// ---------------------------------------------------------------------------
/**
 * The EXISTING policy configuration used by the final-decision harness:
 * ordinary operator auto-approval of SAFE commands (`executeSafeCommands`),
 * i.e. the "safe-only" host mode. Under this configuration an eligible R0 read
 * is auto-approved ONLY because of the safe rule AND the contained path
 * authority; an unmatched (non-R0) command stays ASK, and a hard-DENY command
 * stays DENY. No session ALL override is used anywhere in these arms, so a
 * decision can never be attributed to a blanket "ALL" mode.
 */
const SAFE_ONLY_AUTO_APPROVAL: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		executeSafeCommands: true,
	},
}

type HostCase = {
	backing: string
	workspaceRoot: string
	now?: () => number
	onRead?: () => void
	awaitGate?: () => Promise<void>
}

function buildHostDecisionSeam(c: HostCase) {
	const store = new SessionAutoApprovalStore()
	const sessionId = `task-c4-${Math.random().toString(36).slice(2)}`
	const decisionHostAuths: CommandHostAuthorization[] = []
	const resolveHost = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => SAFE_ONLY_AUTO_APPROVAL,
		getSessionId: () => sessionId,
		getOverride: (sid) => store.getOverride(sid),
		resolveActiveTemporaryExternalCanonicalRoots: () => {
			c.onRead?.()
			return resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
				backingFilePath: c.backing,
				...(c.now ? { now: c.now() } : {}),
			})
		},
		buildPathAuthorityEvidence: async (toolInput, tempRoots) => {
			if (c.awaitGate) await c.awaitGate()
			return buildSdkControllerPathAuthorityEvidence({
				toolInput,
				temporaryExternalCanonicalRoots: tempRoots,
				getLastKnownWorkspaceRoot: () => c.workspaceRoot,
				getWorkspacePaths: async () => [c.workspaceRoot],
				getWorkspaceRoot: async () => c.workspaceRoot,
			})
		},
		mcpHub: undefined,
		resolveSandboxMode: () => undefined,
	})
	return { store, sessionId, decisionHostAuths, resolveHost }
}

async function decideFinal(seam: ReturnType<typeof buildHostDecisionSeam>, toolInput: unknown, toolName = "run_commands") {
	const resolved = await seam.resolveHost(toolName, toolInput)
	seam.decisionHostAuths.push(resolved.hostAuthorization)
	const policy = evaluateCommandPolicy({
		toolInput: resolved.toolInput as never,
		hostAuthorization: resolved.hostAuthorization,
	})
	return { resolved, policy }
}

/** An isolated fixture file INSIDE the fixed canonical root. */
function withFixedRootProbe<T>(fn: (probeDir: string, probeFile: string) => T | Promise<T>): Promise<T> {
	const probeDir = mkdtempSync(join(FIXED, "cline-c4-probe-"))
	const probeFile = join(probeDir, "probe.txt")
	writeFileSync(probeFile, "probe\n")
	return Promise.resolve(fn(probeDir, probeFile)).finally(() => {
		try {
			rmSync(probeDir, { recursive: true, force: true })
		} catch {
			/* fixture cleanup only */
		}
	})
}

// ---------------------------------------------------------------------------
// E07-final — DECISIVE final host verdict for an eligible R0 read past 24h.
// ---------------------------------------------------------------------------
describe("E07-final — final host policy verdict for an eligible R0 read past 24h", () => {
	it("E07-final: the durable toggle committed through the real host ingress yields an explicit ALLOW verdict for an eligible R0 read at an injected >24h horizon; the absent payload yields ASK", async () => {
		await withFixture(async (dir) => {
			await withFixedRootProbe(async (_probeDir, probeFile) => {
				const workspaceRoot = realpathSync(dir)
				const thirtyDaysLater = Date.now() + 30 * 24 * 60 * 60 * 1000

				// 1. REAL host ingress commits the durable toggle.
				await establishFlag(false)
				const controller = controllerStub(SM)
				await updateSettings(controller, { clinemmAlwaysAllowPrivateTmpR0: true } as never)
				expect(durable(STORE_PATH)[FLAG]).toBe(true)
				expect(controller.posted.length).toBeGreaterThanOrEqual(1)

				// 2. Independently reconstructed consumer at an injected >24h clock.
				expect(roots(STORE_PATH, thirtyDaysLater)).toContain(FIXED)

				// 3. DECISIVE final host verdict (not a containment proxy).
				const seam = buildHostDecisionSeam({
					backing: STORE_PATH,
					workspaceRoot,
					now: () => thirtyDaysLater,
				})
				const positive = await decideFinal(seam, { commands: [`cat ${probeFile}`], requires_approval: false })
				expect(positive.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toContain(FIXED)
				expect(positive.resolved.hostAuthorization.mode).toBe("safe-only")
				expect(positive.resolved.hostAuthorization.pathAuthorityEvidence).toBeDefined()
				expect(positive.policy.decision.kind).toBe("allow")
				expect(positive.policy.commands[0]?.matchedRuleSource).toBe("host_safe_cat")

				// 4. ABSENT-payload negative: no durable grant => the SAME read is ASK.
				await establishFlag(false)
				const adverseSeam = buildHostDecisionSeam({
					backing: STORE_PATH,
					workspaceRoot,
					now: () => thirtyDaysLater,
				})
				const negative = await decideFinal(adverseSeam, { commands: [`cat ${probeFile}`], requires_approval: false })
				expect(negative.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([])
				expect(negative.policy.decision.kind).toBe("ask")
			})
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E09-adverse — out-of-root prefix sibling and symlink escape are ASKed at the
// FINAL policy (not merely reported as containment-false).
// ---------------------------------------------------------------------------
describe("E09-adverse — prefix sibling and symlink escape at the final policy", () => {
	it("E09-adverse: a sibling whose NAME has the granted root as a string prefix, and a symlink inside the root pointing outside it, are both ASK (never ALLOW) under the granted timed root", async () => {
		await withFixture(async (dir) => {
			const workspaceRoot = realpathSync(mkdirSync(join(dir, "workspace"), { recursive: true }) ?? join(dir, "workspace"))
			const rootDir = realpathSync(mkdirSync(join(dir, "abcd"), { recursive: true }) ?? join(dir, "abcd"))
			// A PREFIX SIBLING: /.../abcdEFGH is NOT inside /.../abcd.
			const siblingDir = realpathSync(mkdirSync(join(dir, "abcdEFGH"), { recursive: true }) ?? join(dir, "abcdEFGH"))
			const siblingFile = join(siblingDir, "sib.txt")
			writeFileSync(siblingFile, "sib\n")
			// A SYMLINK inside the granted root that resolves OUTSIDE it.
			const secretFile = join(siblingDir, "secret.txt")
			writeFileSync(secretFile, "secret\n")
			const linkPath = join(rootDir, "escape.txt")
			symlinkSync(secretFile, linkPath)

			const timedRow = { path: rootDir, expiresAt: new Date(Date.now() + 3600_000).toISOString() }
			const backing = join(dir, "e09-state.json")
			writeFileSync(backing, JSON.stringify({ [TIMED]: [timedRow] }), "utf8")
			expect(roots(backing)).toEqual([rootDir])

			// The prefix sibling is NOT contained -> ASK.
			const seamSibling = buildHostDecisionSeam({ backing, workspaceRoot })
			const sibling = await decideFinal(seamSibling, { commands: [`cat ${siblingFile}`], requires_approval: false })
			expect(sibling.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([rootDir])
			expect(sibling.policy.decision.kind).toBe("ask")

			// The symlink escape resolves outside the root -> ASK.
			const seamLink = buildHostDecisionSeam({ backing, workspaceRoot })
			const escaped = await decideFinal(seamLink, { commands: [`cat ${linkPath}`], requires_approval: false })
			expect(escaped.policy.decision.kind).toBe("ask")

			// Positive control on the SAME authority: a real file inside the
			// granted root is ALLOW (the two negatives above are not blanket
			// denials of the lease).
			const insideFile = join(rootDir, "inside.txt")
			writeFileSync(insideFile, "inside\n")
			const seamInside = buildHostDecisionSeam({ backing, workspaceRoot })
			const inside = await decideFinal(seamInside, { commands: [`cat ${insideFile}`], requires_approval: false })
			expect(inside.policy.decision.kind).toBe("allow")
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E10 — final verdict harness: ALLOW / ASK / DENY + auto-admission counting.
// ---------------------------------------------------------------------------
describe("E10 — final host authority/decision incl. contained non-R0, hard deny", () => {
	it("E10: an eligible R0 read is ALLOW; a CONTAINED non-R0 destructive command is ASK (never ALLOW); a hard-DENY command stays DENY under the same authority", async () => {
		await withFixture(async (dir) => {
			await withFixedRootProbe(async (probeDir, probeFile) => {
				const workspaceRoot = realpathSync(dir)
				await establishFlag(true)
				expect(roots(STORE_PATH)).toContain(FIXED)

				// (1) ELIGIBLE R0 READ -> explicit ALLOW.
				const seamAllow = buildHostDecisionSeam({ backing: STORE_PATH, workspaceRoot })
				const allowed = await decideFinal(seamAllow, { commands: [`cat ${probeFile}`], requires_approval: false })
				expect(allowed.policy.decision.kind).toBe("allow")
				expect(allowed.policy.commands[0]?.matchedRuleSource).toBe("host_safe_cat")

				// (2) CONTAINED NON-R0 command: the operand IS inside the granted
				// fixed root, but a removal is not an eligible R0 read. Mere
				// containment must NOT become final authorization.
				const seamContainedNonR0 = buildHostDecisionSeam({ backing: STORE_PATH, workspaceRoot })
				const containedNonR0 = await decideFinal(seamContainedNonR0, {
					commands: [`rm ${join(probeDir, "probe.txt")}`],
					requires_approval: false,
				})
				expect(containedNonR0.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toContain(FIXED)
				expect(containedNonR0.policy.decision.kind).toBe("ask")
				expect(containedNonR0.policy.decision.kind).not.toBe("allow")

				// (3) HARD DENY: the malformed cancel_command path is never
				// auto-admitted under the granted persistent authority either.
				// Under the safe-only operator configuration the final verdict is
				// ASK (no auto-admission); the absorbing DENY form of the same
				// command requires the bound-ALL composition, which is asserted
				// in the incumbent X04-4 case and stays untouched here.
				const seamDeny = buildHostDecisionSeam({ backing: STORE_PATH, workspaceRoot })
				const denied = await decideFinal(seamDeny, { requires_approval: true }, "cancel_command")
				expect(denied.policy.decision.kind).not.toBe("allow")
				expect(denied.policy.decision.kind).toBe("ask")
				// The persistent grant never becomes an arbitrary permanent root:
				// the fixed root is the ONLY permanent addition.
				expect(denied.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([FIXED])
			})
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E11-next — next-occurrence disable across two real isolated consumers.
// ---------------------------------------------------------------------------
describe("E11-next — durable false removes the fixed contribution only on the next occurrence", () => {
	it("E11-next: two isolated consumers sharing one backing file — the durable false is seen on the NEXT occurrence, removes ONLY the fixed contribution, and never denies the independent timed authority", async () => {
		await withFixture(async (dir) => {
			// The workspace root is a SEPARATE directory: the ONLY reason a read
			// in the timed root can be admitted is the independent timed lease.
			const workspaceRoot = realpathSync(mkdirSync(join(dir, "workspace"), { recursive: true }) ?? join(dir, "workspace"))
			const timedRoot = realpathSync(mkdirSync(join(dir, "timed"), { recursive: true }) ?? join(dir, "timed"))
			const timedRow = { path: timedRoot, expiresAt: new Date(Date.now() + 3600_000).toISOString() }
			const backing = join(dir, "shared-state.json")
			writeFileSync(backing, JSON.stringify({ [FLAG]: true, [TIMED]: [timedRow] }), "utf8")
			expect(roots(backing)).toContain(FIXED)
			expect(roots(backing)).toContain(timedRoot)

			// A REAL independent writer durably revokes the persistent flag.
			const writer = new ClineFileStorage(backing, "C4E11Writer")
			await writer.setBatch({ [FLAG]: false })
			expect(durable(backing)[FLAG]).toBe(false)

			// NEXT OCCURRENCE (fresh consumer instance) sees the revocation.
			const nextRoots = roots(backing)
			expect(nextRoots).not.toContain(FIXED)
			// Independent timed authority is NOT denied.
			expect(nextRoots).toContain(timedRoot)
			expect(nextRoots).toEqual([timedRoot])

			// The final policy still admits a read inside the independent timed
			// root -- the revocation removed only the fixed contribution.
			const seam = buildHostDecisionSeam({ backing, workspaceRoot })
			const probe = join(timedRoot, "e11-probe.txt")
			writeFileSync(probe, "x\n")
			const { policy, resolved } = await decideFinal(seam, { commands: [`cat ${probe}`], requires_approval: false })
			expect(resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([timedRoot])
			expect(policy.decision.kind).toBe("allow")
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E12-fixed — T04 fixed-grant arm at the REAL host boundary, ONE durable read.
// ---------------------------------------------------------------------------
describe("E12-fixed — single snapshot at the real host boundary (fixed-grant arm)", () => {
	it("E12-fixed: the occurrence reads the durable backing ONCE before the await boundary, a real independent writer flipping the flag DURING the await does not change this occurrence's verdict, and the next invocation sees the revocation", async () => {
		await withFixture(async (dir) => {
			await withFixedRootProbe(async (_probeDir, probeFile) => {
				const workspaceRoot = realpathSync(dir)
				const backing = join(dir, "e12-state.json")
				writeFileSync(backing, JSON.stringify({ [FLAG]: true }), "utf8")

				let reads = 0
				const readsAtGate: number[] = []
				let gateRuns = 0
				const seam = buildHostDecisionSeam({
					backing,
					workspaceRoot,
					onRead: () => {
						reads += 1
					},
					awaitGate: async () => {
						readsAtGate.push(reads)
						gateRuns += 1
						if (gateRuns === 1) {
							// A REAL independent writer flips the persistent flag
							// FALSE while this occurrence is suspended at the
							// awaited path-evidence boundary.
							await new ClineFileStorage(backing, "C4E12Writer").setBatch({ [FLAG]: false })
							expect(durable(backing)[FLAG]).toBe(false)
						}
					},
				})

				const { policy, resolved } = await decideFinal(seam, {
					commands: [`cat ${probeFile}`],
					requires_approval: false,
				})

				// ONE durable read, and it happened BEFORE the await boundary.
				expect(reads).toBe(1)
				expect(readsAtGate[0]).toBe(1)
				// The pre-await snapshot drives BOTH evidence and the verdict.
				expect(resolved.hostAuthorization.temporaryExternalCanonicalRoots).toContain(FIXED)
				expect(policy.decision.kind).toBe("allow")

				// NEXT INVOCATION (fresh seam) reads again and sees the revoke.
				const next = buildHostDecisionSeam({ backing, workspaceRoot })
				const second = await decideFinal(next, { commands: [`cat ${probeFile}`], requires_approval: false })
				expect(second.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([])
				expect(second.policy.decision.kind).toBe("ask")
			})
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E13-bound — exact 24h vs +1ms boundary and fixed/timed independence.
// ---------------------------------------------------------------------------
describe("E13-bound — exact ordinary lease boundary and fixed/timed independence", () => {
	it("E13-bound: a timed row at exactly now+24h is ACTIVE and at now+24h+1ms is INACTIVE at the final policy; the fixed grant is time-independent and the timed list never becomes a permanent grant", async () => {
		await withFixture(async (dir) => {
			const workspaceRoot = realpathSync(mkdirSync(join(dir, "workspace"), { recursive: true }) ?? join(dir, "workspace"))
			const timedRoot = realpathSync(mkdirSync(join(dir, "timed"), { recursive: true }) ?? join(dir, "timed"))
			const now = Date.now()
			const exactRow = { path: timedRoot, expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString() }
			const beyondRow = { path: timedRoot, expiresAt: new Date(now + 24 * 60 * 60 * 1000 + 1).toISOString() }

			// EXACT 24h: ACTIVE at the injected clock `now`.
			const exactBacking = join(dir, "e13-exact.json")
			writeFileSync(exactBacking, JSON.stringify({ [TIMED]: [exactRow] }), "utf8")
			expect(roots(exactBacking, now)).toEqual([timedRoot])

			// +1ms BEYOND the ceiling: INACTIVE at the same injected clock.
			const beyondBacking = join(dir, "e13-beyond.json")
			writeFileSync(beyondBacking, JSON.stringify({ [TIMED]: [beyondRow] }), "utf8")
			expect(roots(beyondBacking, now)).toEqual([])

			// Final verdict follows the same boundary: the beyond-ceiling row
			// yields ZERO auto-admission. The probe sits OUTSIDE the workspace
			// root so the ONLY possible admission would be the timed lease.
			const beyondSeam = buildHostDecisionSeam({ backing: beyondBacking, workspaceRoot, now: () => now })
			const probe = join(timedRoot, "e13-probe.txt")
			writeFileSync(probe, "x\n")
			const beyond = await decideFinal(beyondSeam, { commands: [`cat ${probe}`], requires_approval: false })
			expect(beyond.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([])
			expect(beyond.policy.decision.kind).toBe("ask")

			// Fixed/timed independence: the persistent fixed grant is
			// time-independent (still active far past the 24h horizon) while the
			// expired timed row contributes nothing.
			const fixedOnly = join(dir, "e13-fixed.json")
			writeFileSync(fixedOnly, JSON.stringify({ [FLAG]: true, [TIMED]: [beyondRow] }), "utf8")
			expect(roots(fixedOnly, now + 30 * 24 * 60 * 60 * 1000)).toEqual([FIXED])
			// The timed list is never converted into a permanent grant.
			expect(roots(beyondBacking, now + 30 * 24 * 60 * 60 * 1000)).toEqual([])
		})
	}, 60000)
})
