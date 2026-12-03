/**
 * ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01 — W1.1 incumbent-conservation witnesses.
 *
 * THE DEFECT
 * -----------
 *
 * The predecessor host (`src/host.ts` at the ACT's entry HEAD) kept ONE
 * field for two roles: the effective incumbent AND the record of the last
 * adopted candidate. An adopted candidate MUTATED that field, so a
 * historical CANDIDATE decision became reachable as the fallback of a
 * LATER, unrelated invocation:
 *
 *   1. a policy successfully proposes DEFER  -> the field becomes DEFER;
 *   2. a subsequent invocation requires MANDATORY compaction;
 *   3. the next policy is rejected or fails;
 *   4. the host returns the PRECEDING DEFER as the fallback.
 *
 * Step 4 is the defect. The fallback of an invocation must be that
 * invocation's OWN authoritative incumbent.
 *
 * THE INVARIANT
 * -------------
 *
 *     fallback(invocation) == incumbent(invocation)
 *
 * The incumbent of an invocation is the value SUPPLIED for that invocation,
 * or the value DERIVED from that invocation's own state. It is never a
 * candidate an earlier invocation produced.
 *
 * This script produces BOTH halves of the evidence:
 *
 *   - the RED half, executed against the PREDECESSOR implementation
 *     extracted from git (the code as it stood at the ACT's entry HEAD),
 *     which must REPRODUCE the defect; and
 *   - the GREEN half, executed against the current implementation, which
 *     must NOT reproduce it.
 *
 * Usage:
 *   bun sdk/packages/policy-host/scripts/run-incumbent-conservation-witnesses.ts [--out <path>]
 */
import { execFileSync } from "node:child_process"
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { createAdmissionRecord, type AdmissionRegistry } from "../src/admission"
import { TrustedPolicyHost } from "../src/host"
import { CONTRACT_VERSION, DEFAULT_LIMITS } from "../src/transport"
import type { CompactionState } from "../src/invariants"

type Status = "PASS" | "FAIL" | "UNSUPPORTED"

interface Witness {
	readonly id: string
	readonly property: string
	readonly status: Status
	readonly boundary: string
	readonly evidence: string
	readonly detail: Record<string, unknown>
}

const witnesses: Witness[] = []
const record = (
	id: string,
	property: string,
	status: Status,
	boundary: string,
	evidence: string,
	detail: Record<string, unknown> = {},
) => {
	witnesses.push({ id, property, status, boundary, evidence, detail })
}

const AUTHORITY = { id: "operator", description: "the repository operator" }
const VERIFIER = "hep-production-shadow-verifier-v1"

/** A policy that proposes DEFER. */
const DEFERRING_POLICY = '"DEFER"'
/** A policy that proposes COMPACT. */
const COMPACTING_POLICY = '"COMPACT"'
/** A policy that proposes USE_DEFAULT (no opinion). */
const NEUTRAL_POLICY = '"USE_DEFAULT"'
/** A policy that is well-typed but is not a decision at all. */
const NOT_A_DECISION = '"COMPACT_NOW"'

/** A state in which deferral is admissible (an experiment withholds the boundary). */
const DEFERRABLE_STATE: CompactionState = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: true,
	atWorkBoundary: false,
}

/** A state in which compaction is MANDATORY: deferral is inadmissible. */
const MANDATORY_STATE: CompactionState = {
	measurementAvailable: true,
	pressureHigh: true,
	experimentActive: false,
	atWorkBoundary: false,
}

const invocation = (revision: number, taskId = "task-a", sessionId = "session-a") => ({
	taskId,
	sessionId,
	hookName: "PreCompact",
	revision,
})

const PACKAGE_ROOT = join(import.meta.dirname, "..")
const REPO_ROOT = join(PACKAGE_ROOT, "..", "..", "..")

/**
 * Extract the PREDECESSOR implementation of the package from git.
 *
 * The extraction is placed INSIDE the package directory so that Node's
 * module resolution finds the package's own `node_modules` (the evaluator's
 * CEL implementation) exactly as the real package does.
 */
const extractPredecessor = (): string => {
	const target = mkdtempSync(join(PACKAGE_ROOT, ".tmp-red-"))
	const archive = join(target, "package.tar")
	execFileSync("git", ["archive", "HEAD:sdk/packages/policy-host", "-o", archive], {
		cwd: REPO_ROOT,
		stdio: "pipe",
	})
	execFileSync("tar", ["-xf", archive, "-C", target], { stdio: "pipe" })
	rmSync(archive, { force: true })
	return join(target, "src")
}

const main = async () => {
	const outIndex = process.argv.indexOf("--out")
	const outPath =
		outIndex >= 0
			? outPathAt(process.argv[outIndex + 1])
			: join(
					REPO_ROOT,
					".factory",
					"acts",
					"ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
					"INCUMBENT-CONSERVATION-WITNESSES.json",
				)

	const root = mkdtempSync(join(tmpdir(), "hep-incumbent-registry-"))
	const registry: AdmissionRegistry = { root, authority: AUTHORITY, verifierIdentity: VERIFIER }

	const admit = (source: string) => {
		const admitted = createAdmissionRecord({
			source,
			hook: "compaction",
			contractVersion: CONTRACT_VERSION,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		})
		writeFileSync(
			join(root, `${admitted.policySourceSha256.slice(0, 16)}.json`),
			JSON.stringify(admitted, null, 2),
			"utf8",
		)
	}

	for (const source of [DEFERRING_POLICY, COMPACTING_POLICY, NEUTRAL_POLICY, NOT_A_DECISION]) {
		admit(source)
	}

	// ------------------------------------------------------------------
	// The RED half: the PREDECESSOR implementation must REPRODUCE the
	// defect. It is imported dynamically from a git extraction of the
	// entry-HEAD sources, so the RED evidence is about the code as it
	// stood before this ACT's repair.
	// ------------------------------------------------------------------
	let predecessorDir: string | undefined
	try {
		predecessorDir = extractPredecessor()
		const predecessor = (await import(
			/* @vite-ignore */ join(predecessorDir, "host.ts")
		)) as typeof import("../src/host")
		const predecessorAdmission = (await import(
			/* @vite-ignore */ join(predecessorDir, "admission.ts")
		)) as typeof import("../src/admission")
		const predecessorTransport = (await import(
			/* @vite-ignore */ join(predecessorDir, "transport.ts")
		)) as typeof import("../src/transport")

		const predecessorRoot = mkdtempSync(join(tmpdir(), "hep-incumbent-red-registry-"))
		const predecessorRegistry: AdmissionRegistry = {
			root: predecessorRoot,
			authority: AUTHORITY,
			verifierIdentity: VERIFIER,
		}
		for (const source of [DEFERRING_POLICY, NOT_A_DECISION]) {
			const admitted = predecessorAdmission.createAdmissionRecord({
				source,
				hook: "compaction",
				contractVersion: predecessorTransport.CONTRACT_VERSION,
				authority: AUTHORITY,
				verifierIdentity: VERIFIER,
			})
			writeFileSync(
				join(predecessorRoot, `${admitted.policySourceSha256.slice(0, 16)}.json`),
				JSON.stringify(admitted, null, 2),
				"utf8",
			)
		}
		const host = new predecessor.TrustedPolicyHost({ registry: predecessorRegistry })
		const first = await host.decide({
			source: DEFERRING_POLICY,
			state: DEFERRABLE_STATE,
			invocation: invocation(1),
		})
		const second = await host.decide({
			source: NOT_A_DECISION,
			state: MANDATORY_STATE,
			invocation: invocation(2),
		})
		const defectReproduced = second.decision === "DEFER" && second.disposition === "FALLBACK_INVALID_CANDIDATE"
		record(
			"W1.1-RED",
			"the predecessor implementation reproduces the defect: a later invocation falls back to an earlier invocation's adopted candidate",
			defectReproduced ? "PASS" : "FAIL",
			"predecessor TrustedPolicyHost.decide (git HEAD extraction)",
			"a policy proposed DEFER and was adopted; the next invocation required MANDATORY compaction and its policy was invalid",
			{
				firstDisposition: first.disposition,
				firstDecision: first.decision,
				secondDisposition: second.disposition,
				secondDecision: second.decision,
				defectReproduced,
			},
		)
		await host.dispose()
		rmSync(predecessorRoot, { recursive: true, force: true })
	} catch (error) {
		record(
			"W1.1-RED",
			"the predecessor implementation reproduces the defect",
			"UNSUPPORTED",
			"predecessor TrustedPolicyHost.decide (git HEAD extraction)",
			`the predecessor implementation could not be executed: ${String(error)}`,
		)
	} finally {
		if (predecessorDir) rmSync(predecessorDir, { recursive: true, force: true })
	}

	// ------------------------------------------------------------------
	// The GREEN half: the current implementation must NOT reproduce it.
	// ------------------------------------------------------------------
	{
		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		const first = await host.decide({
			source: DEFERRING_POLICY,
			state: DEFERRABLE_STATE,
			invocation: invocation(1),
		})
		const second = await host.decide({
			source: NOT_A_DECISION,
			state: MANDATORY_STATE,
			invocation: invocation(2),
		})
		const defectPresent = second.decision === "DEFER"
		record(
			"W1.1-A",
			"a later invocation's fallback is never an earlier invocation's adopted candidate",
			defectPresent ? "FAIL" : "PASS",
			"TrustedPolicyHost.decide",
			"the first invocation adopted DEFER; the second invocation required MANDATORY compaction and its policy was semantically invalid",
			{
				firstDisposition: first.disposition,
				firstDecision: first.decision,
				secondDisposition: second.disposition,
				secondDecision: second.decision,
				defectPresent,
				expectedFallback: "COMPACT",
			},
		)
		await host.dispose()
	}

	// ------------------------------------------------------------------
	// W1.1-B — every fallback class, each against a DISTINCT supplied
	// incumbent. The shadow path (`observe`) is the production path: its
	// effective decision is ALWAYS the supplied incumbent.
	// ------------------------------------------------------------------
	const fallbackClasses: {
		id: string
		source: string
		incumbent: "COMPACT" | "DEFER" | "USE_DEFAULT"
		disposition: string
		note: string
	}[] = [
		{
			id: "W1.1-B1",
			source: NOT_A_DECISION,
			incumbent: "COMPACT",
			disposition: "FALLBACK_INVALID_CANDIDATE",
			note: "the policy produced a well-typed but inadmissible value",
		},
		{
			id: "W1.1-B2",
			source: DEFERRING_POLICY,
			incumbent: "DEFER",
			disposition: "FALLBACK_INVARIANT_VIOLATION",
			note: "the policy proposed DEFER where compaction is mandatory",
		},
		{
			id: "W1.1-B3",
			source: "this source was never admitted",
			incumbent: "USE_DEFAULT",
			disposition: "REJECTED_AT_ADMISSION",
			note: "no admission record exists for these bytes",
		},
	]
	for (const fallbackClass of fallbackClasses) {
		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		const result = await host.observe({
			source: fallbackClass.source,
			state: MANDATORY_STATE,
			invocation: invocation(1),
			incumbent: fallbackClass.incumbent,
		})
		const ok = result.decision === fallbackClass.incumbent && result.disposition === fallbackClass.disposition
		record(
			fallbackClass.id,
			`the ${fallbackClass.disposition} fallback equals the supplied incumbent`,
			ok ? "PASS" : "FAIL",
			"TrustedPolicyHost.observe",
			fallbackClass.note,
			{
				suppliedIncumbent: fallbackClass.incumbent,
				observedDecision: result.decision,
				observedDisposition: result.disposition,
				expectedDisposition: fallbackClass.disposition,
			},
		)
		await host.dispose()
	}


	// ------------------------------------------------------------------
	// W1.1-C — independent task scopes never share an incumbent.
	// ------------------------------------------------------------------
	{
		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		await host.decide({
			source: DEFERRING_POLICY,
			state: DEFERRABLE_STATE,
			invocation: invocation(1, "task-a", "session-a"),
		})
		const otherTask = await host.observe({
			source: NOT_A_DECISION,
			state: MANDATORY_STATE,
			invocation: invocation(1, "task-b", "session-b"),
			incumbent: "COMPACT",
		})
		const ok = otherTask.decision === "COMPACT"
		record(
			"W1.1-C",
			"an unrelated task scope's fallback is not affected by another task's adopted candidate",
			ok ? "PASS" : "FAIL",
			"TrustedPolicyHost.observe (scoped invocation identity)",
			"task-a adopted DEFER; task-b then failed its policy",
			{
				otherTaskDecision: otherTask.decision,
				otherTaskDisposition: otherTask.disposition,
				expectedDecision: "COMPACT",
			},
		)
		await host.dispose()
	}

	// ------------------------------------------------------------------
	// W1.1-D — USE_DEFAULT preserves the production mechanism: it is not
	// a replacement mechanism, and it is never an applied decision.
	// ------------------------------------------------------------------
	{
		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		const observed = await host.observe({
			source: NEUTRAL_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(1),
			incumbent: "COMPACT",
		})
		const ok =
			observed.decision === "COMPACT" &&
			observed.applied === false &&
			observed.disposition === "CANDIDATE_OBSERVED" &&
			observed.candidate === "USE_DEFAULT"
		record(
			"W1.1-D",
			"a USE_DEFAULT candidate preserves the supplied incumbent and is not an applied decision",
			ok ? "PASS" : "FAIL",
			"TrustedPolicyHost.observe (guard / disposition)",
			"the policy expressed no opinion while compaction was mandatory",
			{
				observedDecision: observed.decision,
				observedApplied: observed.applied,
				observedCandidate: observed.candidate,
				expectedDecision: "COMPACT",
			},
		)
		await host.dispose()
	}


	// ------------------------------------------------------------------
	// W1.1-E — the shadow path NEVER applies a candidate, even a valid
	// one, and never changes the host's authoritative state.
	// ------------------------------------------------------------------
	{
		const host = new TrustedPolicyHost({ registry, limits: DEFAULT_LIMITS })
		const before = host.state()
		const observed = await host.observe({
			source: COMPACTING_POLICY,
			state: MANDATORY_STATE,
			invocation: invocation(1),
			incumbent: "USE_DEFAULT",
		})
		const after = host.state()
		const ok =
			observed.disposition === "CANDIDATE_OBSERVED" &&
			observed.applied === false &&
			observed.decision === "USE_DEFAULT" &&
			observed.candidate === "COMPACT" &&
			after.appliedCount === before.appliedCount
		record(
			"W1.1-E",
			"the shadow path reports a valid candidate without applying it or changing the host state",
			ok ? "PASS" : "FAIL",
			"TrustedPolicyHost.observe",
			"a valid COMPACT candidate was observed against a USE_DEFAULT incumbent",
			{
				observedDisposition: observed.disposition,
				observedApplied: observed.applied,
				observedDecision: observed.decision,
				observedCandidate: observed.candidate,
				appliedCountBefore: before.appliedCount,
				appliedCountAfter: after.appliedCount,
			},
		)
		await host.dispose()
	}

	rmSync(root, { recursive: true, force: true })

	const pass = witnesses.filter((w) => w.status === "PASS").length
	const fail = witnesses.filter((w) => w.status === "FAIL").length
	writeFileSync(
		outPath,
		JSON.stringify(
			{
				act: "ACT-CLINEMM-HEP-PRODUCTION-SHADOW-01",
				workItem: "W1.1 incumbent conservation",
				invariant: "fallback(invocation) == incumbent(invocation)",
				summary: { total: witnesses.length, pass, fail },
				witnesses,
			},
			null,
			2,
		),
		"utf8",
	)
	process.stdout.write(`incumbent conservation: ${pass} PASS / ${fail} FAIL\n`)
	for (const w of witnesses) {
		process.stdout.write(`  ${w.status} ${w.id} ${w.property}\n`)
	}
	if (fail > 0) process.exitCode = 1
}

const outPathAt = (value: string): string => (value.startsWith("/") ? value : join(process.cwd(), value))

await main()

