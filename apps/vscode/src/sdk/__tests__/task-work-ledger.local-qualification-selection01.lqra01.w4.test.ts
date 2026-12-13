/**
 * ACT-CLINEMM-LOCAL-QUALIFICATION-RECOVERY-AND-ACTIVATION-01 (LQRA-01, W4) —
 * THE OPERATOR-OWNED LOCAL QUALIFICATION SELECTION.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM (the real policy resolver, the real
 * selection composer and the real host-capability check declaration).
 *
 * IT ESTABLISHES THREE THINGS:
 *   S1 ABSENT        -> nothing is selected and NO contract exists, so an
 *                       ordinary task is untouched;
 *   S2 SELECTED      -> the named catalog check is declared BY THE HOST (a real
 *                       capability object) and composed into a contract;
 *   S3 GENERIC TOKEN -> an explicit `none`: a bare "enabled"/"1" can never start
 *                       running an engineering check.
 */

import { afterEach, beforeEach, describe, expect, test } from "vitest"

import { resolveLocalQualificationSelection } from "../task-work-ledger/activation-policy"
import { resolveAuthorizedLocalQualificationContract } from "../task-work-ledger/local-qualification-selection"
import { hasAuthorizedLocalCheckCapability } from "../task-work-ledger/local-working-copy-qualification"

const SELECTOR = "CLINEMM_TWL_LOCAL_QUALIFICATION"
let saved: string | undefined

beforeEach(() => {
	saved = process.env[SELECTOR]
	delete process.env[SELECTOR]
})

afterEach(() => {
	if (saved === undefined) delete process.env[SELECTOR]
	else process.env[SELECTOR] = saved
})

describe("LQRA-01 W4 — operator-owned local qualification selection", () => {
	test("S1 ABSENT: no selection, no contract, ordinary tasks untouched", () => {
		expect(resolveLocalQualificationSelection()).toEqual({ selection: "none", source: "disabled_default" })
		expect(resolveAuthorizedLocalQualificationContract()).toBeUndefined()
	})

	test("S2 SELECTED: the host declares the named catalog check", () => {
		process.env[SELECTOR] = "repository-hygiene"
		expect(resolveLocalQualificationSelection()).toEqual({ selection: "repository-hygiene", source: "environment" })

		const contract = resolveAuthorizedLocalQualificationContract()
		// THE CHECK IS HOST DATA: it carries the in-process host capability, so a
		// look-alike supplied anywhere else can never substitute for it.
		expect(contract).toBeDefined()
		expect(hasAuthorizedLocalCheckCapability((contract as NonNullable<typeof contract>).check)).toBe(true)
		expect((contract as NonNullable<typeof contract>).check.checkId).toBe("repository-hygiene")
		expect((contract as NonNullable<typeof contract>).check.relevantPaths).toEqual(["factory/scripts"])
		expect((contract as NonNullable<typeof contract>).requiredAssurance).toBe("LOCAL_ENGINEERING_CHECK")
	})

	test("S3 GENERIC TOKEN: a bare truthy value selects nothing", () => {
		for (const token of ["1", "true", "yes"]) {
			process.env[SELECTOR] = token
			expect(resolveLocalQualificationSelection()).toEqual({ selection: "none", source: "environment" })
			expect(resolveAuthorizedLocalQualificationContract()).toBeUndefined()
		}
	})
})
