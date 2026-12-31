/**
 * ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
 * W2d — COMPARATOR ADVERSE CONTROLS.
 *
 * ACT-CLINEMM-LRI-01-C2-C2-... (W1c) — ADAPTED to the repaired context-bound
 * comparator. The ORIGINAL 16 controls are CONSERVED IN MEANING: each injects
 * the same integrity violation and requires the same REFUSAL. Only the fixture
 * SHAPE was adapted (a complete control row now carries the frozen per-case
 * required fields, the typed case evidence and the trusted-subject bindings).
 * Discriminating integrity expansions follow the original 16.
 *
 * These are CONTROLS OF THE COMPARATOR ITSELF, not correspondence evidence.
 * Every identity is explicitly control-labelled and the admission route is
 * COMPARATOR_CONTROL, so no control can be admitted as real qualification
 * evidence. They are run on ISOLATED COPIES — never on a genuine artifact.
 *
 *   bun lri01c2.comparator-adverse-controls.ts [--root <repoRoot>]
 */

import {
	type CorrespondenceRow,
	CorrespondenceRefusal,
	type QualificationContext,
	type RequiredSubject,
	compareRoster,
	createQualificationContext,
	validateRow,
} from "./lri01c2.correspondence-compare"
import { FROZEN_CORRESPONDENCE_PATH } from "./lri01c2.correspondence-roster"
import { contractIndex } from "./lri01c2c2.case-contract"
import { CONTROL_SUBJECT, buildControlRow } from "./lri01c2c2.comparator-control-fixtures"

interface ControlOutcome {
	name: string
	rejected: boolean
	detail: string
}

const results: ControlOutcome[] = []

function expectRejection(name: string, run: () => void): void {
	try {
		run()
		results.push({ name, rejected: false, detail: "NOT REJECTED — the comparator accepted it" })
	} catch (error) {
		results.push({
			name,
			rejected: true,
			detail: error instanceof CorrespondenceRefusal ? error.message : String(error),
		})
	}
}

function expectVerdictRefusal(
	name: string,
	run: () => { pass: boolean; discrepancies: string[] },
): void {
	const verdict = run()
	if (verdict.pass || verdict.discrepancies.length === 0) {
		results.push({ name, rejected: false, detail: "NOT REJECTED — verdict passed" })
		return
	}
	results.push({ name, rejected: true, detail: verdict.discrepancies.slice(0, 3).join(" | ") })
}

/** Build the control context, optionally with a modified subject. */
function controlContext(rosterPath: string, overrides: Partial<RequiredSubject> = {}): QualificationContext {
	return createQualificationContext(rosterPath, { ...CONTROL_SUBJECT, ...overrides })
}

function main(): number {
	const args = process.argv.slice(2)
	const flag = (name: string): string | undefined => {
		const index = args.indexOf(name)
		return index >= 0 ? args[index + 1] : undefined
	}
	const root = flag("--root") ?? process.cwd()
	const rosterPath = `${root}/${FROZEN_CORRESPONDENCE_PATH}`
	const context = controlContext(rosterPath)
	const keys = context.roster.rows.map((row) => row.caseKey)
	const contract = contractIndex()
	const key = (index: number): string => keys[index]!

	/** A complete, well-formed control row for a frozen key. */
	const row = (
		caseKey: string,
		side: "expected" | "observed",
		overrides: Partial<CorrespondenceRow> = {},
	): CorrespondenceRow =>
		buildControlRow(context.roster, contract.get(caseKey)!, caseKey, side, overrides)

	/** The complete control row set for one side. */
	const side = (which: "expected" | "observed"): CorrespondenceRow[] =>
		keys.map((caseKey) => row(caseKey, which))

	// ---- a CONTROL baseline that the comparator accepts ---------------------
	const baseExpected = side("expected")
	const baseObserved = side("observed")
	const baseline = compareRoster(baseExpected, baseObserved, context)
	if (!baseline.pass) {
		console.log(
			`[lri01c2-adverse] BASELINE CONTROL BROKEN — the control fixture must pass before controls mean anything: ${baseline.discrepancies.slice(0, 5).join(" | ")}`,
		)
		return 1
	}
	console.log(
		`[lri01c2-adverse] baseline control passes: ${baseline.agreedCount}/${keys.length} synthetic control rows agree (route=${CONTROL_SUBJECT.route})`,
	)

	// ---- 1. field mismatch ------------------------------------------------
	expectVerdictRefusal("field-mismatch", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			outcome: { ...observed[0]!.outcome, result: "failure" },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- 2. missing row ----------------------------------------------------
	expectVerdictRefusal("missing-row", () =>
		compareRoster(baseExpected, baseObserved.slice(1), context),
	)

	// ---- 3. duplicate row --------------------------------------------------
	expectVerdictRefusal("duplicate-row", () =>
		compareRoster(baseExpected, [...baseObserved, row(key(0), "observed")], context),
	)

	// ---- 4. extra key ------------------------------------------------------
	expectVerdictRefusal("extra-key", () =>
		compareRoster(
			baseExpected,
			[
				...baseObserved,
				{ ...row(key(0), "observed"), caseKey: "C99.notAFrozenKey" } as CorrespondenceRow, // gitleaks:allow
			],
			context,
		),
	)

	// ---- 5. key substitution ------------------------------------------------
	expectVerdictRefusal("key-substitution", () => {
		const observed = side("observed")
		observed[0] = row(key(1), "observed")
		return compareRoster(baseExpected, observed, context)
	})

	// ---- 6. roster digest drift --------------------------------------------
	// A required roster digest that is not the frozen anchor is refused.
	expectRejection("roster-digest-drift", () => {
		controlContext(rosterPath, {
			rosterDigest: "0000000000000000000000000000000000000000000000000000000000000000",
		})
	})

	// ---- 7. harness digest drift -------------------------------------------
	expectVerdictRefusal("harness-digest-drift", () => {
		const drifted = controlContext(rosterPath, { harnessDigest: "another-harness-digest" })
		return compareRoster(baseExpected, baseObserved, drifted)
	})

	// ---- 8. unexecuted observation (empty outcome) --------------------------
	expectRejection("unexecuted-empty-outcome", () => {
		validateRow(row(key(0), "observed", { outcome: {} }), context)
	})

	// ---- 9. unknown outcome field ------------------------------------------
	expectRejection("unknown-outcome-field", () => {
		const base = row(key(0), "observed")
		validateRow(row(key(0), "observed", { outcome: { ...base.outcome, inventedVerdictFlag: true } }), context)
	})

	// ---- 10. wrong field type ----------------------------------------------
	expectRejection("wrong-field-type", () => {
		const base = row(key(0), "observed")
		validateRow(row(key(0), "observed", { outcome: { ...base.outcome, payloadPresent: "yes" } }), context)
	})

	// ---- 11. fabricated / empty provenance ---------------------------------
	expectRejection("fabricated-empty-provenance", () => {
		const base = row(key(0), "observed")
		validateRow(
			row(key(0), "observed", { provenance: { ...base.provenance, collector: "  " } }),
			context,
		)
	})

	// ---- 12. missing real command in provenance ----------------------------
	expectRejection("missing-command-argv", () => {
		const base = row(key(0), "observed")
		validateRow(row(key(0), "observed", { provenance: { ...base.provenance, commandArgv: [] } }), context)
	})

	// ---- 13. invalid evidence class ----------------------------------------
	expectRejection("invalid-evidence-class", () => {
		validateRow(
			row(key(0), "observed", {
				evidenceClass: "INSTALLED_LIVE" as unknown as CorrespondenceRow["evidenceClass"],
			}),
			context,
		)
	})

	// ---- 14. wrong schema version ------------------------------------------
	expectRejection("wrong-schema-version", () => {
		validateRow(row(key(0), "observed", { schemaVersion: "lri01.c2.correspondence/2" }), context)
	})

	// ---- 15. null vs missing must NOT be conflated ------------------------
	// An explicit null is NOT a substitute for the frozen required value, and a
	// deleted field is NOT the same as a present null.
	expectVerdictRefusal("null-vs-missing-conflation", () => {
		const observed = side("observed")
		const index = keys.indexOf("C01.sameLabel.otherResponder.refused")
		observed[index] = row(keys[index]!, "observed", {
			outcome: { ...observed[index]!.outcome, failureKind: null },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- 16. partial row set (both sides short) ----------------------------
	expectVerdictRefusal("partial-row-set-both-sides", () =>
		compareRoster(baseExpected.slice(0, 24), baseObserved.slice(0, 24), context),
	)

	// =======================================================================
	// W1c — DISCRIMINATING INTEGRITY EXPANSIONS (subject binding, field
	// contract, F/M/input binding, typed evidence, route separation)
	// =======================================================================

	/** Apply the same mutation to both sides. */
	const mutateBoth = (
		mutate: (candidate: CorrespondenceRow) => CorrespondenceRow,
	): { expected: CorrespondenceRow[]; observed: CorrespondenceRow[] } => ({
		expected: baseExpected.map(mutate),
		observed: baseObserved.map(mutate),
	})

	// ---- E1. BOTH sides carry the SAME foreign source digest ---------------
	// Matching-but-foreign is NOT admissible: the digest must be the ADMITTED
	// subject, not merely equal on both sides.
	expectVerdictRefusal("both-sides-identical-foreign-source-digest", () => {
		const pair = mutateBoth(
			(candidate) =>
				({
					...candidate,
					provenance: { ...candidate.provenance, sourceDigest: "foreign-source-digest" },
				}) as CorrespondenceRow,
		)
		return compareRoster(pair.expected, pair.observed, context)
	})

	// ---- E2. observed foreign roster digest --------------------------------
	expectVerdictRefusal("observed-foreign-roster-digest", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			provenance: { ...observed[0]!.provenance, rosterDigest: "ff".repeat(32) },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E3. missing required subject binding ------------------------------
	expectRejection("missing-required-subject-binding", () => {
		controlContext(rosterPath, { sourceDigest: "   " })
	})

	// ---- E4. wrong expected harness digest ---------------------------------
	expectVerdictRefusal("wrong-expected-harness-digest", () => {
		const expected = side("expected")
		expected[0] = row(key(0), "expected", {
			provenance: { ...expected[0]!.provenance, harnessDigest: "some-other-harness-digest" },
		})
		return compareRoster(expected, baseObserved, context)
	})

	// ---- E5. forged / foreign observed invocation --------------------------
	expectVerdictRefusal("forged-observed-invocation", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			provenance: {
				...observed[0]!.provenance,
				commandArgv: ["bun", "not-the-admitted-command.ts"],
			},
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E6. control fixture cannot be admitted as REAL evidence -----------
	// The QUALIFICATION route refuses control-labelled provenance outright.
	expectVerdictRefusal("control-fixture-refused-as-real-evidence", () => {
		const qualification = createQualificationContext(rosterPath, {
			...CONTROL_SUBJECT,
			route: "QUALIFICATION",
		})
		return compareRoster(baseExpected, baseObserved, qualification)
	})

	// ---- E7. both sides missing the SAME required field --------------------
	expectVerdictRefusal("both-sides-missing-required-field", () => {
		const strip = (rows: CorrespondenceRow[]): CorrespondenceRow[] =>
			rows.map((candidate) => {
				const outcome: Record<string, unknown> = { ...candidate.outcome }
				delete outcome.result
				return { ...candidate, outcome } as CorrespondenceRow
			})
		return compareRoster(strip(baseExpected), strip(baseObserved), context)
	})

	// ---- E8. extra / unapplicable outcome field ----------------------------
	expectVerdictRefusal("extra-unapplicable-outcome-field", () => {
		const add = (rows: CorrespondenceRow[]): CorrespondenceRow[] =>
			rows.map(
				(candidate) =>
					({
						...candidate,
						outcome: { ...candidate.outcome, settlement: "settled" },
					}) as CorrespondenceRow,
			)
		return compareRoster(add(baseExpected), add(baseObserved), context)
	})

	// ---- E9. wrong frozen F binding ----------------------------------------
	expectVerdictRefusal("wrong-f-binding", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", { fIds: ["F07"] })
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E10. wrong frozen M binding ---------------------------------------
	expectVerdictRefusal("wrong-m-binding", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", { mutantKeys: ["M16"] })
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E11. wrong frozen input binding (N3) ------------------------------
	expectVerdictRefusal("wrong-input-binding", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			input: { scenarioKey: key(0), inputFactsDigest: "0".repeat(64) },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E12. wrong typed evidence relation --------------------------------
	// The frozen prose relation "result count <= limit" must actually hold.
	expectVerdictRefusal("wrong-typed-evidence-relation", () => {
		const observed = side("observed")
		const index = keys.indexOf("C05.resultLimit.truncated")
		observed[index] = row(keys[index]!, "observed", {
			caseEvidence: { limit: 1, resultCount: 5 },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E13. missing required typed evidence ------------------------------
	expectVerdictRefusal("missing-required-typed-evidence", () => {
		const observed = side("observed")
		const index = keys.indexOf("C02.siblingConserved.afterWithdraw")
		observed[index] = row(keys[index]!, "observed", { caseEvidence: {} })
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E14. extra case-evidence key not a frozen obligation --------------
	expectVerdictRefusal("extra-case-evidence-key", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			caseEvidence: { inventedObservation: true },
		})
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E15. F07 protected-state pair missing on the observed side --------
	expectVerdictRefusal("f07-protected-state-missing", () => {
		const observed = side("observed")
		const index = keys.indexOf("C06.listFleet.protectedStateConserved")
		observed[index] = row(keys[index]!, "observed", { outcome: {} })
		return compareRoster(baseExpected, observed, context)
	})

	// ---- E16. identical expected/observed collector identity ---------------
	// The compiled oracle and the production collector must be distinguishable.
	expectVerdictRefusal("identical-collector-identity", () => {
		const collapsed = createQualificationContext(rosterPath, {
			...CONTROL_SUBJECT,
			productionCollector: CONTROL_SUBJECT.oracleCollector,
		})
		return compareRoster(baseExpected, baseObserved, collapsed)
	})

	// ---- E17. observed runtime class not admitted --------------------------
	expectVerdictRefusal("observed-runtime-class-not-admitted", () => {
		const observed = side("observed")
		observed[0] = row(key(0), "observed", {
			provenance: { ...observed[0]!.provenance, runtimeClass: "INSTALLED_LIVE" },
		})
		return compareRoster(baseExpected, observed, context)
	})

	const rejected = results.filter((r) => r.rejected).length
	for (const r of results) {
		console.log(
			`[lri01c2-adverse] ${r.rejected ? "REFUSED" : "ACCEPTED(BAD)"} ${r.name} :: ${r.detail}`,
		)
	}
	console.log(`[lri01c2-adverse] controls=${results.length} refused=${rejected}`)
	if (rejected !== results.length) {
		console.log("[lri01c2-adverse] FAILED — at least one integrity violation was NOT refused")
		return 1
	}
	console.log("[lri01c2-adverse] OK — every injected integrity violation was refused")
	return 0
}

if (import.meta.main) {
	process.exit(main())
}


