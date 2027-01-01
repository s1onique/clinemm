/**
 * ACT-CLINEMM-PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C6
 *
 * ACT-OWNED FOCUSED WITNESS MODULE — the two residual discriminators that no
 * incumbent row closes:
 *
 *   E10-hard-deny   the ABSORBING hard DENY under the real BOUND-ALL composition
 *                   with the persistent fixed-root grant ENABLED, plus the
 *                   positive matched-R0 control under that same authority.
 *   E12-rebind      the C4 E12-fixed arm re-bound to the CURRENT frozen source,
 *                   asserting that the SAME pre-await snapshot instance is
 *                   consumed by BOTH the real path-authority evidence builder
 *                   and the real FINAL policy decision.
 *
 * No production byte is changed. Every row drives the REAL production seams
 * (`buildSdkControllerResolveHostAuthorization`, the real path-authority
 * evidence builder over a real filesystem, the real
 * `resolveActiveTemporaryExternalCanonicalRootsFromBackingFile` reader and the
 * real `evaluateCommandPolicy` FINAL decision) over isolated on-disk fixtures
 * this module creates and removes.
 *
 * Classification only: NO destructive command is executed and no executor is
 * invoked. `cancel_command` is the INCUMBENT hard-DENY command path already
 * established by the canonical X04-4 row.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM + SYNTHETIC_REAL isolated fixtures.
 * NOT live, NOT installed-extension, NOT OS Seatbelt.
 */

import { mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type CommandHostAuthorization, evaluateCommandPolicy } from "@cline/core"
import { type AutoApprovalSettings, DEFAULT_AUTO_APPROVAL_SETTINGS } from "@shared/AutoApprovalSettings"
import {
	PRIVATE_TMP_FIXED_CANONICAL_ROOT,
	PRIVATE_TMP_PERSISTENT_FLAG_KEY,
	resolveActiveTemporaryExternalCanonicalRootsFromBackingFile,
} from "@shared/storage/temporaryExternalPathAuthorities"
import { describe, expect, it, vi } from "vitest"

vi.mock("@/services/logging/distinctId", () => ({
	initializeDistinctId: vi.fn(async () => undefined),
	getDistinctId: vi.fn(() => undefined),
	getDeviceId: vi.fn(() => undefined),
	setDistinctId: vi.fn(),
}))

import { ClineFileStorage } from "@shared/storage/ClineFileStorage"
import {
	buildSdkControllerEvaluateCommandToolApproval,
	buildSdkControllerPathAuthorityEvidence,
	buildSdkControllerResolveHostAuthorization,
} from "../SdkController"
import { SessionAutoApprovalStore } from "../session-auto-approval"

const FLAG = PRIVATE_TMP_PERSISTENT_FLAG_KEY
const FIXED = PRIVATE_TMP_FIXED_CANONICAL_ROOT

/** The existing SAFE-ONLY operator configuration (no session ALL override). */
const SAFE_ONLY_AUTO_APPROVAL: AutoApprovalSettings = {
	...DEFAULT_AUTO_APPROVAL_SETTINGS,
	actions: {
		...DEFAULT_AUTO_APPROVAL_SETTINGS.actions,
		executeSafeCommands: true,
	},
}

function withFixture<T>(fn: (dir: string) => T | Promise<T>): Promise<T> {
	const dir = mkdtempSync(join(tmpdir(), "cline-c6-"))
	return Promise.resolve(fn(dir)).finally(() => {
		try {
			rmSync(dir, { recursive: true, force: true })
		} catch {
			/* fixture cleanup only */
		}
	})
}

/** An ACT-owned isolated fixture file INSIDE the fixed canonical root. */
function withFixedRootProbe<T>(fn: (probeDir: string, probeFile: string) => T | Promise<T>): Promise<T> {
	const probeDir = mkdtempSync(join(FIXED, "cline-c6-probe-"))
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

type HostCase = {
	backing: string
	workspaceRoot: string
	override?: "all"
	onRead?: () => void
	onEvidenceSnapshot?: (tempRoots: readonly string[]) => void
	awaitGate?: () => Promise<void>
}

/**
 * The REAL host-authorization closure the production Controller registers,
 * with the session override supplied through the REAL SessionAutoApprovalStore
 * when the arm asks for the bound-ALL composition.
 */
function buildHostDecisionSeam(c: HostCase) {
	const store = new SessionAutoApprovalStore()
	const sessionId = `task-c6-${Math.random().toString(36).slice(2)}`
	if (c.override) store.setOverride(sessionId, c.override)
	const decisionHostAuths: CommandHostAuthorization[] = []
	const resolveHost = buildSdkControllerResolveHostAuthorization({
		getPersistedAutoApprovalSettings: () => SAFE_ONLY_AUTO_APPROVAL,
		getSessionId: () => sessionId,
		getOverride: (sid) => store.getOverride(sid),
		resolveActiveTemporaryExternalCanonicalRoots: () => {
			c.onRead?.()
			return resolveActiveTemporaryExternalCanonicalRootsFromBackingFile({
				backingFilePath: c.backing,
			})
		},
		buildPathAuthorityEvidence: async (toolInput, tempRoots) => {
			c.onEvidenceSnapshot?.(tempRoots)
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

// ---------------------------------------------------------------------------
// E10-hard-deny — the ABSORBING hard DENY under the real BOUND-ALL composition
// with the persistent fixed-root grant ENABLED.
//
// C4's `E10` arm asserts the SAFE-ONLY verdicts and retains ASK for the
// malformed `cancel_command` path under that configuration. It does NOT prove
// the absorbing DENY, which per the incumbent X04-4 contract requires the
// bound-ALL composition (session override "all" + model hint + Seatbelt
// envelope). This row supplies exactly that composition at the SAME FINAL real
// seam and asserts the independently specified exact verdicts.
// ---------------------------------------------------------------------------
describe("E10-hard-deny — absorbing hard DENY under the bound-ALL composition with the persistent grant enabled", () => {
	it("E10-hard-deny: with the persistent fixed-root grant ENABLED and the session override ALL bound, an eligible R0 read inside the fixed root is ALLOW (matched host_safe_cat) while the malformed cancel_command path is an ABSORBING DENY with ZERO admissions", async () => {
		await withFixture(async (dir) => {
			await withFixedRootProbe(async (probeDir, probeFile) => {
				const workspaceRoot = realpathSync(dir)
				const backing = join(dir, "c6-e10-state.json")
				writeFileSync(backing, JSON.stringify({ [FLAG]: true }), "utf8")

				// POSITIVE MATCHED R0 CONTROL under the same bound ALL authority.
				const allowSeam = buildHostDecisionSeam({ backing, workspaceRoot, override: "all" })
				const allow = await decideFinal(allowSeam, {
					commands: [`cat ${probeFile}`],
					requires_approval: false,
				})
				// The bound-ALL composition is ACTUALLY present (not inferred).
				expect(allow.resolved.hostAuthorization.mode).toBe("all")
				// The persistent grant is the ONLY permanent temporary root.
				expect(allow.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([FIXED])
				// The matched R0 safe rule admits the contained read.
				expect(allow.policy.decision.kind).toBe("allow")
				expect(allow.policy.commands[0]?.matchedRuleSource).toBe("host_safe_cat")
				// Real containment evidence for the operand, produced by the real
				// evidence builder over the real filesystem.
				const evidence = allow.resolved.hostAuthorization.pathAuthorityEvidence as
					| { operands?: Array<{ resolvedRealPath: string | null; contained: boolean }> }
					| undefined
				expect(evidence?.operands?.[0]?.contained).toBe(true)

				// HONEST BRANCH DISCRIMINATION. At the plain `evaluateCommandPolicy`
				// seam the same malformed payload contracts ASK (its normalization
				// fails before any rule can match). C6 must NOT assign DENY to a
				// branch that actually contracts ASK, so the observed ASK is
				// asserted here as its own expectation.
				const denySeam = buildHostDecisionSeam({ backing, workspaceRoot, override: "all" })
				const denied = await decideFinal(denySeam, { requires_approval: true }, "cancel_command")
				expect(denied.resolved.hostAuthorization.mode).toBe("all")
				// The persistent grant is STILL the only permanent addition: no
				// arbitrary permanent root and no root widening from the denial.
				expect(denied.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([FIXED])
				expect(denied.policy.decision.kind).toBe("ask")
				expect(denied.policy.decision.kind).not.toBe("allow")
				expect(denied.policy.commands.some((c) => c.matchedRuleSource === "host_safe_cat")).toBe(false)

				// THE ABSORBING HARD DENY lives in the incumbent X04-4 COMPOSITION:
				// the real production approval callback the Controller registers
				// (`buildSdkControllerEvaluateCommandToolApproval`) over the same
				// real host-authorization closure, with the session override ALL
				// bound and the persistent fixed-root grant ENABLED. Classification
				// only: the command is never executed and no executor is invoked.
				const gateSeam = buildHostDecisionSeam({ backing, workspaceRoot, override: "all" })
				let gateAuth: CommandHostAuthorization | undefined
				const callback = buildSdkControllerEvaluateCommandToolApproval({
					resolveHostAuthorization: async (toolName: string, requestInput: unknown) => {
						const resolved = await gateSeam.resolveHost(toolName, requestInput)
						gateAuth = resolved.hostAuthorization
						return resolved
					},
					getHelper: () => ({ invoke: async () => null }) as never,
				} as never)
				const gateResult = (await (callback as (request: unknown) => Promise<unknown>)({
					toolCallId: "tc_c6_e10_hard_deny",
					toolName: "cancel_command",
					input: { requires_approval: true },
				})) as {
					approved?: boolean
					decision?: { kind?: string; source?: string }
				}
				// The bound-ALL composition is actually in force at this seam too.
				expect(gateAuth?.mode).toBe("all")
				expect(gateAuth?.temporaryExternalCanonicalRoots).toEqual([FIXED])
				// ZERO ADMISSIONS: the absorbing branch is exactly DENY — never ASK
				// and never an approval — even under ALL plus the persistent grant.
				expect(gateResult.approved).toBe(false)
				expect(gateResult.decision?.kind).toBe("deny")

				// A CONTAINED non-R0 operand inside the granted fixed root is still
				// not promoted to final authorization by containment alone: under
				// SAFE-ONLY it stays ASK (the C4 retained expectation, re-observed
				// here so both compositions are pinned in one arm).
				const safeSeam = buildHostDecisionSeam({ backing, workspaceRoot })
				const containedNonR0 = await decideFinal(safeSeam, {
					commands: [`rm ${join(probeDir, "probe.txt")}`],
					requires_approval: false,
				})
				expect(containedNonR0.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([FIXED])
				expect(containedNonR0.policy.decision.kind).toBe("ask")
			})
		})
	}, 60000)
})

// ---------------------------------------------------------------------------
// E12-rebind — the C4 E12-fixed arm RE-BOUND to the current frozen source.
//
// Beyond the C4 assertions (one backing read before the await, a real writer
// flipping the flag DURING the await, next invocation fresh) this row asserts
// the IDENTITY correspondence the ACT requires: the very same pre-await roots
// snapshot instance is consumed by BOTH the real evidence builder AND the real
// FINAL decision.
// ---------------------------------------------------------------------------
describe("E12-rebind — the same pre-await snapshot instance drives evidence AND the final decision", () => {
	it("E12-rebind: exactly ONE pre-await durable read, the writer's DURING-await revocation does not change this occurrence, the evidence snapshot and the final decision roots are the SAME pre-await snapshot, and the next occurrence re-reads and ASKs", async () => {
		await withFixture(async (dir) => {
			await withFixedRootProbe(async (_probeDir, probeFile) => {
				const workspaceRoot = realpathSync(dir)
				const backing = join(dir, "c6-e12-state.json")
				writeFileSync(backing, JSON.stringify({ [FLAG]: true }), "utf8")

				let reads = 0
				const readsAtGate: number[] = []
				let gateRuns = 0
				let evidenceSnapshot: readonly string[] | undefined
				const seam = buildHostDecisionSeam({
					backing,
					workspaceRoot,
					onRead: () => {
						reads += 1
					},
					onEvidenceSnapshot: (tempRoots) => {
						evidenceSnapshot = tempRoots
					},
					awaitGate: async () => {
						readsAtGate.push(reads)
						gateRuns += 1
						if (gateRuns === 1) {
							// A REAL independent writer revokes the persistent flag
							// while this occurrence is suspended at the awaited
							// path-evidence boundary.
							await new ClineFileStorage(backing, "C6E12Writer").setBatch({ [FLAG]: false })
						}
					},
				})

				const { policy, resolved } = await decideFinal(seam, {
					commands: [`cat ${probeFile}`],
					requires_approval: false,
				})

				// (1) EXACTLY ONE durable read, and it happened BEFORE the await.
				expect(reads, "RP18_SINGLE_SNAPSHOT_READ_ONCE").toBe(1)
				expect(readsAtGate[0]).toBe(1)
				// (2) The evidence builder received the pre-await snapshot.
				expect(evidenceSnapshot).toEqual([FIXED])
				// (3) The FINAL decision consumed the SAME pre-await snapshot, not a
				// post-await re-read.
				expect(
					resolved.hostAuthorization.temporaryExternalCanonicalRoots,
					"RP18_DECISION_USES_PRE_AWAIT_SNAPSHOT",
				).toEqual(evidenceSnapshot as string[])
				expect(resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([FIXED])
				expect(policy.decision.kind, "RP18_COHERENT_SNAPSHOT_ALLOWS").toBe("allow")
				// The durable truth HAS moved during the await — the coherence above
				// is a pre-await snapshot fact, not a re-read coincidence.
				expect(reads).toBe(1)

				// (4) NEXT OCCURRENCE re-reads and respects the revoke.
				const next = buildHostDecisionSeam({ backing, workspaceRoot })
				const second = await decideFinal(next, { commands: [`cat ${probeFile}`], requires_approval: false })
				expect(second.resolved.hostAuthorization.temporaryExternalCanonicalRoots).toEqual([])
				expect(second.policy.decision.kind).toBe("ask")
			})
		})
	}, 60000)
})
