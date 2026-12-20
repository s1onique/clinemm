/**
 * ACT-CLINEMM-VE-BRQ-04-A — INDEPENDENT DISCRIMINATOR SUITE (C01–C09) for the
 * pure production decision relation.
 *
 * WHAT THIS IS
 * ------------
 * Targeted discriminating witnesses over the PURE production decision module
 * (`../task-work-ledger/baseline-relative-decision`). They establish condition
 * independence and non-vacuity — NOT a second harness and NOT a verdict.
 *
 * WHAT THIS IS NOT
 * ----------------
 *   - NOT a host settlement, NOT a credit issuance, NOT an authenticated receipt.
 *     A `non_regression_credit` / `absolute_pass` output is CONDITIONAL SEMANTIC
 *     ELIGIBILITY GIVEN ALL MODELED PREMISES, not host-authoritative fact.
 *   - NOT a re-implementation of the classifier in the test: the expected results
 *     are stated literally from the frozen contract and compared to the ACTUAL
 *     module output.
 *   - EVIDENCE CLASS: SYNTHETIC (generated/model-only pure inputs) except where
 *     noted; real paired-seam witnesses live in the BRQ-03-C1 suite.
 */

import { describe, expect, test } from "vitest"

import {
	admitBroAbsolute,
	admitBroCredit,
	admitBroRelative,
	type BroDecisionBaselineContent,
	type BroDecisionBaselineState,
	type BroDecisionComparisonAuth,
	type BroDecisionCreditContext,
	type BroDecisionDefinitionId,
	type BroDecisionObservation,
	type BroDecisionOutcome,
	type BroDecisionRelativeAuthorization,
	type BroDecisionRunnerId,
	type BroDecisionScopeAuth,
	type BroDecisionSubjectId,
	broDecisionCreditName,
	broDecisionStateName,
	classifyBroPair,
	stepBroBaselineState,
} from "../task-work-ledger/baseline-relative-decision"

const REPO = "repo-A"
const BASE_SUBJECT: BroDecisionSubjectId = { commitOid: "c-base", treeOid: "t-base", contentDigest: "d-base" }
const CUR_SUBJECT: BroDecisionSubjectId = { commitOid: "c-cur", treeOid: "t-cur", contentDigest: "d-cur" }
const DEF: BroDecisionDefinitionId = {
	family: "clinemm.commit-subject.bun-test.v1",
	checkId: "check-1",
	definitionDigest: "defdigest-1",
}
const RUNNER: BroDecisionRunnerId = { executableDigest: "exe-digest-1", runtimeVersion: "bun-1.4.4" }
const POLICY = "policy-1"
const ORACLE_ENV = "oracle-1"
const BASE_INV = "invocation-base"
const CUR_INV = "invocation-subject"
const TASK = "task-1"
const SESSION = "session-1"
const ITEM = "obligation-1"
const REQREV = 1
const EPOCH = 0
const BASE_OBS = "obs-base-1"
const SUBJ_OBS = "obs-subj-1"

const AUTH: BroDecisionScopeAuth = {
	repoId: REPO,
	baselineSubject: BASE_SUBJECT,
	currentSubject: CUR_SUBJECT,
	defId: DEF,
	runner: RUNNER,
	policyRev: POLICY,
	oracleEnv: ORACLE_ENV,
	baselineEpoch: EPOCH,
	baselineInvocation: BASE_INV,
	subjectInvocation: CUR_INV,
}
const REQ_AB = ["t/a", "t/b"]
const pass: BroDecisionOutcome = { kind: "pass" }
const fail = (text: string): BroDecisionOutcome => ({ kind: "fail", signature: { kind: "known", text } })
const failUnknown: BroDecisionOutcome = { kind: "fail", signature: { kind: "unknown" } }

type Cases = readonly { readonly caseId: string; readonly outcome: BroDecisionOutcome }[]
type Obs = BroDecisionObservation
const termFor = (cases: Cases): Obs["terminal"] =>
	cases.some((c) => c.outcome.kind === "fail") ? { kind: "exit", code: 1 } : { kind: "exit", code: 0 }

function obs(role: "baseline" | "subject", cases: Cases, overrides: Partial<Obs> = {}): Obs {
	return {
		role,
		repoId: REPO,
		subjectId: role === "baseline" ? BASE_SUBJECT : CUR_SUBJECT,
		defId: DEF,
		runner: RUNNER,
		policyRev: POLICY,
		oracleEnv: ORACLE_ENV,
		obsId: role === "baseline" ? BASE_OBS : SUBJ_OBS,
		invocationId: role === "baseline" ? BASE_INV : CUR_INV,
		taskId: TASK,
		sessionId: SESSION,
		obligationId: ITEM,
		requestRevision: REQREV,
		baselineEpoch: EPOCH,
		completeness: { kind: "complete" },
		terminal: termFor(cases),
		compat: "compatible",
		stability: "stable",
		anchor: "host_anchored",
		validation: "validated",
		cases,
		...overrides,
	}
}

const binding = () => ({ taskId: TASK, sessionId: SESSION, obligationId: ITEM, requestRevision: REQREV })
const A1 = { n: 1 }
function contentFor(obsId: string, required: readonly string[]): BroDecisionBaselineContent {
	return {
		role: "baseline",
		repoId: REPO,
		subjectId: BASE_SUBJECT,
		defId: DEF,
		policyRev: POLICY,
		obsId,
		required,
		authorizedObservation: true,
		compatiblePolicy: true,
	}
}
function authFor(rev: number, obsId: string, required: readonly string[], admitsNewCases: boolean): BroDecisionComparisonAuth {
	return {
		revision: rev,
		scope: AUTH,
		baselineObsId: obsId,
		required,
		admitsNewCases,
		requiredAssurance: A1,
		binding: binding(),
	}
}
function posState(auth: BroDecisionComparisonAuth): BroDecisionBaselineState {
	return stepBroBaselineState(
		stepBroBaselineState(
			{ kind: "no_baseline" },
			{ kind: "establish", content: contentFor(auth.baselineObsId, auth.required), authorized: true, hostOperator: true },
		),
		{ kind: "authorize_comparison", auth, authorized: true, hostOperator: true },
	)
}
const AUTH_POS = authFor(1, BASE_OBS, REQ_AB, false)
const ST_POS = posState(AUTH_POS)

function relCtx(b: Obs, s: Obs, overrides: Partial<BroDecisionCreditContext> = {}): BroDecisionCreditContext {
	const auth = overrides.authorization?.auth ?? AUTH_POS
	return {
		obligation: { kind: "non_regression", requiredAssurance: A1, binding: binding() },
		baseline: b,
		subject: s,
		claim: { result: classifyBroPair(b, s, auth.scope, auth.required, auth.admitsNewCases) },
		authorization: { present: true, committed: true, auth, providedAssurance: A1 },
		absolute: { relationHolds: false, authorized: false, current: false, bound: false },
		state: ST_POS,
		...overrides,
	}
}
const absEv = (ok: boolean) => ({ relationHolds: ok, authorized: ok, current: ok, bound: ok })

const CLEAN_AB: Cases = [
	{ caseId: "t/a", outcome: pass },
	{ caseId: "t/b", outcome: pass },
]
const PERSIST: Cases = [
	{ caseId: "t/a", outcome: fail("sig-A") },
	{ caseId: "t/b", outcome: pass },
]

describe("ACT-CLINEMM-VE-BRQ-04-A — pure production decision relation (R1/R2/R3)", () => {
	test("C01 complete clean compatible pair -> PASS and modeled relative credit positive", () => {
		const b = obs("baseline", CLEAN_AB)
		const s = obs("subject", CLEAN_AB)
		expect(classifyBroPair(b, s, AUTH, REQ_AB, false)).toBe("PASS")
		const credit = admitBroCredit(relCtx(b, s))
		expect(credit).toEqual({ kind: "non_regression_credit" })
		expect(broDecisionCreditName(credit)).toBe("NON_REGRESSION_CREDIT")
	})

	test("C02 retained historical failing case/signature -> BASELINE_PRESERVED and credit positive", () => {
		const b = obs("baseline", PERSIST)
		const s = obs("subject", PERSIST)
		expect(classifyBroPair(b, s, AUTH, REQ_AB, false)).toBe("BASELINE_PRESERVED")
		expect(admitBroCredit(relCtx(b, s))).toEqual({ kind: "non_regression_credit" })
	})

	test("C03 all-fixed debt PASS, reduction BASELINE_PRESERVED, replaced equal-count failure REGRESSION, new failing additive case REGRESSION", () => {
		expect(
			classifyBroPair(
				obs("baseline", [
					{ caseId: "t/a", outcome: fail("sig-A") },
					{ caseId: "t/b", outcome: pass },
				]),
				obs("subject", CLEAN_AB),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("PASS")
		expect(
			classifyBroPair(
				obs("baseline", [
					{ caseId: "t/a", outcome: fail("sig-A") },
					{ caseId: "t/b", outcome: fail("sig-B") },
				]),
				obs("subject", [
					{ caseId: "t/a", outcome: fail("sig-A") },
					{ caseId: "t/b", outcome: pass },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("BASELINE_PRESERVED")
		expect(
			classifyBroPair(
				obs("baseline", [
					{ caseId: "t/a", outcome: fail("sig-A") },
					{ caseId: "t/b", outcome: pass },
				]),
				obs("subject", [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: fail("sig-B") },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("REGRESSION")
		expect(
			classifyBroPair(
				obs("baseline", CLEAN_AB),
				obs("subject", [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: pass },
					{ caseId: "t/c", outcome: fail("sig-C") },
				]),
				AUTH,
				REQ_AB,
				true,
			),
		).toBe("REGRESSION")
	})

	test("C04 known-changed REGRESSION, unknown INDETERMINATE, mixed (novel + unknown) INDETERMINATE precedence", () => {
		const base = obs("baseline", [
			{ caseId: "t/a", outcome: fail("sig-A") },
			{ caseId: "t/b", outcome: pass },
		])
		expect(
			classifyBroPair(
				base,
				obs("subject", [
					{ caseId: "t/a", outcome: fail("sig-A2") },
					{ caseId: "t/b", outcome: pass },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("REGRESSION")
		expect(
			classifyBroPair(
				base,
				obs("subject", [
					{ caseId: "t/a", outcome: failUnknown },
					{ caseId: "t/b", outcome: pass },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("INDETERMINATE")
		const base2 = obs("baseline", [
			{ caseId: "t/a", outcome: fail("sig-A") },
			{ caseId: "t/b", outcome: fail("sig-B") },
			{ caseId: "t/c", outcome: pass },
		])
		const mixed2 = obs("subject", [
			{ caseId: "t/a", outcome: fail("sig-A2") },
			{ caseId: "t/b", outcome: failUnknown },
			{ caseId: "t/c", outcome: pass },
		])
		expect(classifyBroPair(base2, mixed2, AUTH, ["t/a", "t/b", "t/c"], false)).toBe("INDETERMINATE")
	})

	test("C05 incomplete / skipped / duplicate / missing-required / unauthorized additive / terminal contradiction / unsupported exit / instability fail closed", () => {
		const base = obs("baseline", CLEAN_AB)
		const clean = (o: Partial<Obs> = {}, cases: Cases = CLEAN_AB): Obs => obs("subject", cases, o)
		expect(
			classifyBroPair(base, clean({ completeness: { kind: "incomplete", reason: "truncated" } }), AUTH, REQ_AB, false),
		).toBe("INDETERMINATE")
		expect(
			classifyBroPair(
				base,
				clean({}, [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: { kind: "skip" } },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("INDETERMINATE")
		expect(
			classifyBroPair(
				base,
				clean({}, [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: { kind: "error" } },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("INDETERMINATE")
		expect(
			classifyBroPair(
				base,
				clean({}, [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: pass },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("INDETERMINATE")
		expect(classifyBroPair(base, clean({}, [{ caseId: "t/a", outcome: pass }]), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		expect(
			classifyBroPair(
				base,
				clean({}, [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: pass },
					{ caseId: "t/c", outcome: pass },
				]),
				AUTH,
				REQ_AB,
				false,
			),
		).toBe("INDETERMINATE")
		expect(classifyBroPair(base, obs("subject", PERSIST, { terminal: { kind: "exit", code: 0 } }), AUTH, REQ_AB, false)).toBe(
			"INDETERMINATE",
		)
		for (const terminal of [
			{ kind: "timeout" },
			{ kind: "cancelled" },
			{ kind: "runner_error" },
			{ kind: "unavailable" },
			{ kind: "contradictory" },
			{ kind: "exit", code: 2 },
		] as Obs["terminal"][]) {
			expect(classifyBroPair(base, clean({ terminal }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		}
		expect(classifyBroPair(base, clean({ stability: "unstable" }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		expect(classifyBroPair(base, clean({ stability: "unknown" }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		expect(classifyBroPair(base, clean({ compat: "unknown" }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		expect(classifyBroPair(base, clean({ anchor: "unanchored" }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		expect(classifyBroPair(base, clean({ validation: "unvalidated" }), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
	})

	test("C06 binding / current authority / observation identity / assurance controls refuse ineligible outcomes", () => {
		const b = obs("baseline", CLEAN_AB)
		const s = obs("subject", CLEAN_AB)
		const base = relCtx(b, s)
		expect(admitBroCredit(relCtx(b, s, { authorization: { ...base.authorization, present: false } }))).toEqual({
			kind: "refused",
			cause: "missing_authorization",
		})
		expect(admitBroCredit(relCtx(b, s, { authorization: { ...base.authorization, committed: false } }))).toEqual({
			kind: "refused",
			cause: "missing_authorization",
		})
		expect(admitBroCredit(relCtx(b, s, { state: { kind: "no_baseline" } }))).toEqual({
			kind: "refused",
			cause: "stale_epoch",
		})
		expect(
			admitBroCredit(
				relCtx(b, s, {
					obligation: { kind: "non_regression", requiredAssurance: A1, binding: { ...binding(), taskId: "task-2" } },
				}),
			),
		).toEqual({ kind: "refused", cause: "binding_mismatch" })
		expect(admitBroCredit(relCtx(obs("baseline", CLEAN_AB, { obsId: "obs-other" }), s))).toEqual({
			kind: "refused",
			cause: "binding_mismatch",
		})
		expect(
			admitBroCredit(
				relCtx(b, s, { obligation: { kind: "non_regression", requiredAssurance: { n: 2 }, binding: binding() } }),
			),
		).toEqual({ kind: "refused", cause: "assurance_mismatch" })
		const regBase = obs("baseline", [
			{ caseId: "t/a", outcome: fail("sig-A") },
			{ caseId: "t/b", outcome: pass },
		])
		const regSubj = obs("subject", [
			{ caseId: "t/a", outcome: pass },
			{ caseId: "t/b", outcome: fail("sig-B") },
		])
		expect(admitBroCredit(relCtx(regBase, regSubj))).toEqual({ kind: "refused", cause: "result_not_eligible" })
		const lowProvided: BroDecisionRelativeAuthorization = {
			present: true,
			committed: true,
			auth: AUTH_POS,
			providedAssurance: { n: 0 },
		}
		expect(admitBroCredit(relCtx(b, s, { authorization: lowProvided }))).toEqual({
			kind: "refused",
			cause: "assurance_mismatch",
		})
	})

	test("C07 supersession / replacement currentness distinguished; verdict cannot advance state", () => {
		// replace CLEARS the comparison and advances the epoch -> prior authorization is stale.
		const stRepCleared = stepBroBaselineState(ST_POS, {
			kind: "replace",
			content: contentFor("obs-base-2", REQ_AB),
			authorized: true,
			hostOperator: true,
		})
		expect(broDecisionStateName(stRepCleared)).toBe("ADMITTED(e1,noauth)")
		expect(admitBroCredit(relCtx(obs("baseline", CLEAN_AB), obs("subject", CLEAN_AB), { state: stRepCleared }))).toEqual({
			kind: "refused",
			cause: "stale_epoch",
		})
		// re-authorization in the new epoch requalifies (same-source fresh evaluation honoured).
		const stReauth = stepBroBaselineState(stRepCleared, {
			kind: "authorize_comparison",
			auth: { ...AUTH_POS, scope: { ...AUTH, baselineEpoch: 1 }, baselineObsId: "obs-base-2" },
			authorized: true,
			hostOperator: true,
		})
		expect(broDecisionStateName(stReauth)).toBe("ADMITTED(e1,bound)")
		const baseE1 = obs("baseline", CLEAN_AB, { baselineEpoch: 1, obsId: "obs-base-2" })
		const subjE1 = obs("subject", CLEAN_AB, { baselineEpoch: 1 })
		const authE1 = { ...AUTH_POS, scope: { ...AUTH, baselineEpoch: 1 }, baselineObsId: "obs-base-2" }
		expect(
			admitBroCredit(
				relCtx(baseE1, subjE1, {
					authorization: { present: true, committed: true, auth: authE1, providedAssurance: A1 },
					state: stReauth,
				}),
			),
		).toEqual({ kind: "non_regression_credit" })
		const stSup = stepBroBaselineState(ST_POS, {
			kind: "supersede_comparison",
			auth: authFor(2, BASE_OBS, REQ_AB, false),
			authorized: true,
			hostOperator: true,
		})
		expect(broDecisionStateName(stSup)).toBe("ADMITTED(e0,bound)")
		expect(admitBroCredit(relCtx(obs("baseline", CLEAN_AB), obs("subject", CLEAN_AB), { state: stSup }))).toEqual({
			kind: "refused",
			cause: "stale_epoch",
		})
		const base = relCtx(obs("baseline", CLEAN_AB), obs("subject", CLEAN_AB))
		expect(
			admitBroCredit(
				relCtx(obs("baseline", CLEAN_AB), obs("subject", CLEAN_AB), {
					authorization: { ...base.authorization, auth: authFor(2, BASE_OBS, REQ_AB, false) },
					state: stSup,
				}),
			),
		).toEqual({ kind: "non_regression_credit" })
		expect(broDecisionStateName(stepBroBaselineState(ST_POS, { kind: "candidate_evaluation", verdict: "PASS" }))).toBe(
			"ADMITTED(e0,bound)",
		)
		expect(broDecisionStateName(stepBroBaselineState(ST_POS, { kind: "unauthorized" }))).toBe("ADMITTED(e0,bound)")
	})

	test("C08 absolute evidence positive/negative; relative changes never affect absolute decision", () => {
		const b = obs("baseline", CLEAN_AB)
		const s = obs("subject", CLEAN_AB)
		const mkAbs = (
			abs: ReturnType<typeof absEv>,
			overrides: Partial<BroDecisionCreditContext> = {},
		): BroDecisionCreditContext => ({
			obligation: { kind: "absolute", requiredAssurance: A1, binding: binding() },
			baseline: b,
			subject: s,
			claim: { result: "REGRESSION" },
			authorization: { present: false, committed: false, auth: AUTH_POS, providedAssurance: A1 },
			absolute: abs,
			state: { kind: "no_baseline" },
			...overrides,
		})
		expect(admitBroCredit(mkAbs(absEv(true)))).toEqual({ kind: "absolute_pass" })
		expect(admitBroCredit(mkAbs(absEv(true), { state: ST_POS }))).toEqual({ kind: "absolute_pass" })
		expect(admitBroCredit(mkAbs(absEv(false)))).toEqual({ kind: "refused", cause: "absolute_evidence_not_valid" })
		expect(admitBroAbsolute(mkAbs(absEv(false)))).toEqual({ kind: "refused", cause: "absolute_evidence_not_valid" })
		// a relative PASS/BASELINE_PRESERVED never yields absolute pass
		expect(
			admitBroCredit({
				obligation: { kind: "absolute", requiredAssurance: A1, binding: binding() },
				baseline: b,
				subject: s,
				claim: { result: "PASS" },
				authorization: { present: true, committed: true, auth: AUTH_POS, providedAssurance: A1 },
				absolute: absEv(false),
				state: ST_POS,
			}),
		).toEqual({ kind: "refused", cause: "absolute_evidence_not_valid" })
		expect(admitBroRelative(relCtx(b, s)).kind).toBe("non_regression_credit")
	})

	test("C09 permutation invariance and meaningful negative-control disagreement detector", () => {
		const basePerm = obs("baseline", [
			{ caseId: "t/b", outcome: pass },
			{ caseId: "t/a", outcome: fail("sig-A") },
		])
		const subjPerm = obs("subject", [
			{ caseId: "t/b", outcome: pass },
			{ caseId: "t/a", outcome: fail("sig-A") },
		])
		const original = classifyBroPair(obs("baseline", PERSIST), obs("subject", PERSIST), AUTH, REQ_AB, false)
		expect(original).toBe("BASELINE_PRESERVED")
		expect(classifyBroPair(basePerm, subjPerm, AUTH, REQ_AB, false)).toBe(original)
		expect(classifyBroPair(obs("subject", CLEAN_AB), obs("baseline", CLEAN_AB), AUTH, REQ_AB, false)).toBe("INDETERMINATE")
		// targeted disagreement detector: a deliberately-wrong classifier must disagree with the real one.
		const wrong = (_b: Obs, _s: Obs): string => "BASELINE_PRESERVED"
		const inputs: Array<[Obs, Obs, readonly string[], boolean]> = [
			[obs("baseline", CLEAN_AB), obs("subject", CLEAN_AB), REQ_AB, false],
			[
				obs("baseline", [
					{ caseId: "t/a", outcome: fail("sig-A") },
					{ caseId: "t/b", outcome: pass },
				]),
				obs("subject", [
					{ caseId: "t/a", outcome: pass },
					{ caseId: "t/b", outcome: fail("sig-B") },
				]),
				REQ_AB,
				false,
			],
		]
		const disagreements = inputs.filter(([b, s, req, adm]) => classifyBroPair(b, s, AUTH, req, adm) !== wrong(b, s))
		expect(disagreements.length).toBeGreaterThan(0)
	})
})
