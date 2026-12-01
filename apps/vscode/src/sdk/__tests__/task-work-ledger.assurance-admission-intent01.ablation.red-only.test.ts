/**
 * ACT-CLINEMM-TWL-ASSURANCE-AND-EVIDENCE-INTENT-01 (W6) — RELEASE-ONLY ABLATION
 * WITNESS.
 *
 * This file ASSERTS THE DEFECT, on purpose. It is the executable discriminator for
 * the malformed-condition admission correction:
 *
 *   - against the UNCORRECTED tree (`162a16b2b`) it PASSES, because a malformed
 *     reserved machine-verification condition is committed as a
 *     `semantic_attestation` obligation and can then be discharged by a model
 *     attestation;
 *   - against the CORRECTED tree it FAILS, because that condition is refused
 *     before any kernel mutation.
 *
 * It is therefore NOT part of the post-correction GREEN gate. It is excluded from
 * the base `vitest.config.ts` (same disposition as
 * `transient-containment-reconciliation-repair01.red-only.tcrr01.test.ts`) and is
 * run EXPLICITLY against a reverted production tree, through its DEDICATED config:
 *
 *     # revert only the admission correction
 *     git stash -- apps/vscode/src/sdk/task-work-ledger
 *     bunx vitest run --config vitest.config.aaei01-ablation.ts
 *     git stash pop
 *
 * CORRECTION-01 (W5): this header previously documented
 * `--config vitest.config.ts <this file>`. That invocation cannot work: Vitest
 * applies the config's `exclude` list even when a positional file filter is
 * supplied, so the base config finds NO test files and the ablation silently
 * reports "no tests" instead of executing. `vitest.config.aaei01-ablation.ts`
 * includes exactly this file and excludes nothing, so it is the only config that
 * makes the witness an executable subject.
 *
 * A PASS in that execution is the ablation result: removing the correction
 * restores the defect. A FAIL on the corrected tree is the expected release
 * behaviour.
 */

import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterEach, describe, expect, test } from "vitest"
import { TWL_ASSURANCE_SEMANTIC_ATTESTATION, TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED } from "../task-work-ledger/contracts"
import { buildTaskWorkLedgerTool } from "../task-work-ledger/ledger-tool"
import { openTaskWorkLedgerForSession, type TaskWorkLedgerSessionBinding } from "../task-work-ledger/session-binding"

/** The EXACT conditions committed by dogfood 08, preserved verbatim. */
const DOGFOOD08_REPO_IDENTITY = "structure:docs/round-c/repo-identity.md|HEAD 42de653b59708e712d694aeb9732f822b7f8fe5b"
const DOGFOOD08_VERDICT_MATRIX = "structure:docs/round-c/verdict-matrix.md|R1|R2|R3|R4|R5|R6|R7|R8|R9|R10"

const tempRoots: string[] = []

afterEach(() => {
	while (tempRoots.length > 0) {
		fs.rmSync(tempRoots.pop() as string, { recursive: true, force: true })
	}
})

describe("ABLATION — the malformed-to-semantic fallback (asserts the DEFECT)", () => {
	test("ABLATION: a malformed reserved condition COMMITS as semantic_attestation and is attestation-dischargeable", async () => {
		const ws = fs.mkdtempSync(path.join(os.tmpdir(), "twl-ablation-ws-"))
		const sessions = fs.mkdtempSync(path.join(os.tmpdir(), "twl-ablation-s-"))
		tempRoots.push(ws, sessions)
		fs.mkdirSync(path.join(ws, "docs", "round-c"), { recursive: true })
		fs.writeFileSync(path.join(ws, "docs", "round-c", "evidence.txt"), "R1 R2 R3\n")

		const binding = (await openTaskWorkLedgerForSession({
			sessionId: "session-ablation",
			taskId: "session-ablation",
			objective: "ablation",
			completionCondition: "The audit is complete",
			items: [],
			enabled: true,
			sessionsDir: sessions,
			workspaceRoots: [ws],
			completionPolicy: TWL_POLICY_SEMANTIC_ATTESTATION_AUTHORIZED,
			rootAssurance: TWL_ASSURANCE_SEMANTIC_ATTESTATION,
		})) as TaskWorkLedgerSessionBinding

		const tool = buildTaskWorkLedgerTool(binding, () => true)
		const call = async (input: Record<string, unknown>) => {
			const raw = await tool.execute(input, {} as never)
			return Array.isArray(raw) ? raw[0] : raw
		}
		const token = () => binding.coordinator.engineeringRevisionValue()
		const find = (id: string) => binding.coordinator.model().items.find((candidate) => candidate.itemId === id)

		const proposed = await call({
			operation: "propose_breakdown",
			expectedRevision: token(),
			parentItemId: "root",
			items: [
				{ itemId: "repo-identity", title: "Record identity", verificationCondition: DOGFOOD08_REPO_IDENTITY },
				{ itemId: "verdict-matrix", title: "Record matrix", verificationCondition: DOGFOOD08_VERDICT_MATRIX },
			],
		})

		// THE DEFECT: the malformed condition is COMMITTED, not refused.
		expect(proposed.ok).toBe(true)
		expect(proposed.disposition).toBe("committed")
		// THE DEFECT: no machine-verification admission was performed.
		expect(proposed.inadmissibleConditions).toBeUndefined()
		expect(proposed.malformedConditions).toBeUndefined()
		// THE DEFECT: the effective assurance became semantic attestation.
		expect(find("repo-identity")?.assuranceRequirement).toBe("semantic_attestation")
		expect(find("verdict-matrix")?.assuranceRequirement).toBe("semantic_attestation")
		// THE DEFECT: the immutable condition is recorded verbatim as prose.
		expect(binding.verificationContractFor("repo-identity").kind).toBe("semantic_claim")

		// THE DEFECT: the obligation is then dischargeable by a model attestation
		// backed by otherwise legitimate evidence. (Dogfood 08 supplied no
		// attestations at the observed snapshot; this establishes the MECHANISM,
		// not a historical claim.)
		await call({ operation: "select", expectedRevision: token(), itemId: "repo-identity" })
		const attested = await call({
			operation: "attest_completion",
			expectedRevision: token(),
			itemId: "repo-identity",
			attestationId: "att-ablation",
			account: "The repository identity is recorded at the head above.",
			evidenceRefs: [path.join(ws, "docs", "round-c", "evidence.txt")],
		})
		expect(attested.ok).toBe(true)
		expect(find("repo-identity")?.state).toBe("attested")
	})
})
