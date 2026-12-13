/**
 * ACT-CLINEMM-COMMITTED-SUBJECT-QUALIFICATION-01 (CSQ-01, W0.2) — F24:
 * THERE IS NO IMPLICIT EXPERIMENTAL AUTHORIZATION.
 *
 * THE DEFECT THIS WITNESSES
 * -------------------------
 * `admitAuthorizedExecutablePredicate(taskId)` carried
 *
 *     profile: TWLExecutableQualificationProfile =
 *         TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE
 *
 * so a caller that named NO authority obtained a POSITIVE experimental
 * authorization. Every containment guard that reads the admitted profile was
 * then satisfied by a DEFAULT rather than by a decision, and the admission
 * claimed an authorization nobody had performed.
 *
 * WHAT REPLACES IT
 * ----------------
 * `profile` is REQUIRED. The caller must name the profile that actually
 * admitted the predicate, so "who authorized this" is answered at the call
 * site and cannot be answered by omission.
 *
 * WHY `.length` IS THE WITNESS
 * ----------------------------
 * `Function.prototype.length` is the number of parameters BEFORE the first
 * defaulted one. With the implicit default the function reported 1; with a
 * required parameter it reports 2. That is a direct, executable observation of
 * the property being repaired — it does not depend on reading a comment.
 *
 * EVIDENCE CLASS: REAL_PRODUCTION_SEAM — the real admission helper the
 * production admission path and the containment guards consume.
 */

import { describe, expect, test } from "vitest"

import {
	TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE,
	type TWLExecutableQualificationProfile,
} from "../task-work-ledger/activation-policy"
import { TWL_QUALIFICATION_EXECUTABLE_REQUIRED, TWL_QUALIFICATION_NONE } from "../task-work-ledger/contracts"
import { admitAuthorizedExecutablePredicate } from "../task-work-ledger/executable-qualification-producer"

const TASK_ID = "session-csq01-w0-admission-authority"

describe("CSQ-01 W0.2 — executable predicate admission authority (F24)", () => {
	test("the admission has no defaulted profile parameter", () => {
		// 1 would mean `profile` was defaulted, i.e. an admission could be
		// obtained by OMITTING the authorization. 2 means it must be named.
		expect(admitAuthorizedExecutablePredicate.length).toBe(2)
	})

	test("an explicitly experimental admission carries exactly that profile", () => {
		const admitted = admitAuthorizedExecutablePredicate(TASK_ID, TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)
		expect(admitted.profile).toBe(TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)
	})

	test("a non-experimental admission is NOT silently upgraded to the experiment", () => {
		const admitted = admitAuthorizedExecutablePredicate(TASK_ID, "none")
		expect(admitted.profile).toBe("none")
		expect(admitted.profile).not.toBe(TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE)
	})

	test("the profile is the caller's decision, not a value the admission invents", () => {
		const profiles: readonly TWLExecutableQualificationProfile[] = ["none", TWL_EXECUTABLE_QUALIFICATION_EXPERIMENTAL_PROFILE]
		const admitted = profiles.map((profile) => admitAuthorizedExecutablePredicate(TASK_ID, profile))
		expect(admitted.map((admission) => admission.profile)).toEqual([...profiles])
	})

	test("the generic qualification requirement is conserved", () => {
		// The requirement is a TASK-LEVEL obligation and is independent of any
		// predicate admission. Removing the implicit profile must not have
		// touched it.
		expect(TWL_QUALIFICATION_NONE).toBe("none")
		expect(TWL_QUALIFICATION_EXECUTABLE_REQUIRED).toBe("executable_qualification_required")
		expect(TWL_QUALIFICATION_EXECUTABLE_REQUIRED).not.toBe(TWL_QUALIFICATION_NONE)
	})
})
