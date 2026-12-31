/**
 * ACT-CLINEMM-LRI-01-C2-C1-PINNED-RUNTIME-AND-EXECUTABLE-FORMAL-CLOSURE-01
 * W2d — COMPARATOR ADVERSE CONTROLS.
 *
 * These are CONTROLS OF THE COMPARATOR ITSELF, not correspondence evidence.
 * They construct SYNTHETIC row documents (explicitly labelled
 * COMPARATOR_CONTROL) and then INJECT each integrity violation the frozen
 * rules name, requiring the comparator to REFUSE it.
 *
 * They are run on ISOLATED COPIES — never on a genuine accepted artifact.
 * A comparator that cannot detect a wrong claim is itself rejected.
 *
 *   bun lri01c2.comparator-adverse-controls.ts [--root <repoRoot>]
 */

import {
	type CorrespondenceRow,
	compareRoster,
	CorrespondenceRefusal,
	validateRow,
} from "./lri01c2.correspondence-compare"
import { extractFrozenRoster } from "./lri01c2.correspondence-roster"

const ROSTER_DIGEST = "727689301d1506d2bc6b7425e55dde58c4e983178152b16709a75aee8d5cf9b6"
const HARNESS_DIGEST = "control-fixture-harness-digest"

/** Build ONE synthetic control row for a frozen key. NOT an observation. */
function controlRow(caseKey: string, side: "expected" | "observed"): CorrespondenceRow {
	return {
		schemaVersion: "lri01.c2.correspondence/1",
		caseKey,
		side,
		evidenceClass: "SYNTHETIC_REAL",
		// COMPARATOR_CONTROL: a deliberately simple closed outcome. This is NOT a
		// production observation and is never treated as one.
		outcome: {
			result: "success",
			failureKind: null,
			selectedIdentity: "4711-aaaa",
			echoedIdentity: "4711-aaaa",
			payloadPresent: true,
			sessionBound: true,
			published: true,
		},
		provenance: {
			collector: "COMPARATOR_CONTROL",
			runtimeClass: "COMPARATOR_CONTROL",
			commandArgv: ["bun", "lri01c2.comparator-adverse-controls.ts"],
			sourceDigest: "control-fixture-source-digest",
			rosterDigest: ROSTER_DIGEST,
			harnessDigest: HARNESS_DIGEST,
		},
	}
}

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

const DIGESTS = { rosterDigest: ROSTER_DIGEST, harnessDigest: HARNESS_DIGEST }

function main(): number {
	const args = process.argv.slice(2)
	const flag = (name: string): string | undefined => {
		const index = args.indexOf(name)
		return index >= 0 ? args[index + 1] : undefined
	}
	const root = flag("--root") ?? process.cwd()
	const roster = extractFrozenRoster(
		`${root}/docs/acts/ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01/CORRESPONDENCE.md`,
	)
	const keys = roster.rows.map((row) => row.caseKey)
	const keySet = new Set(keys)

	// ---- a CONTROL baseline that the comparator accepts ---------------------
	const baseExpected = keys.map((key) => controlRow(key, "expected"))
	const baseObserved = keys.map((key) => controlRow(key, "observed"))
	const baseline = compareRoster(baseExpected, baseObserved, keys, DIGESTS)
	if (!baseline.pass) {
		console.log(
			`[lri01c2-adverse] BASELINE CONTROL BROKEN — the control fixture must pass before controls mean anything: ${baseline.discrepancies.slice(0, 5).join(" | ")}`,
		)
		return 1
	}
	console.log(
		`[lri01c2-adverse] baseline control passes: ${baseline.agreedCount}/${keys.length} synthetic control rows agree`,
	)

	// ---- 1. field mismatch ------------------------------------------------
	expectVerdictRefusal("field-mismatch", () => {
		const observed = keys.map((key) => controlRow(key, "observed"))
		observed[0] = {
			...observed[0]!,
			outcome: { ...observed[0]!.outcome, result: "failure" },
		} as CorrespondenceRow
		return compareRoster(baseExpected, observed, keys, DIGESTS)
	})

	// ---- 2. missing row ----------------------------------------------------
	expectVerdictRefusal("missing-row", () =>
		compareRoster(baseExpected, baseObserved.slice(1), keys, DIGESTS),
	)

	// ---- 3. duplicate row --------------------------------------------------
	expectVerdictRefusal("duplicate-row", () =>
		compareRoster(baseExpected, [...baseObserved, controlRow(keys[0]!, "observed")], keys, DIGESTS),
	)

	// ---- 4. extra key ------------------------------------------------------
	expectVerdictRefusal("extra-key", () =>
		compareRoster(
			baseExpected,
			[...baseObserved, controlRow("C99.notAFrozenKey", "observed")],
			keys,
			DIGESTS,
		),
	)

	// ---- 5. key substitution ------------------------------------------------
	expectVerdictRefusal("key-substitution", () => {
		const observed = keys.map((key) => controlRow(key, "observed"))
		observed[0] = controlRow(keys[1]!, "observed")
		return compareRoster(baseExpected, observed, keys, DIGESTS)
	})

	// ---- 6. roster digest drift --------------------------------------------
	expectVerdictRefusal("roster-digest-drift", () =>
		compareRoster(baseExpected, baseObserved, keys, {
			...DIGESTS,
			rosterDigest: "0000000000000000000000000000000000000000000000000000000000000000",
		}),
	)

	// ---- 7. harness digest drift -------------------------------------------
	expectVerdictRefusal("harness-digest-drift", () =>
		compareRoster(baseExpected, baseObserved, keys, {
			...DIGESTS,
			harnessDigest: "another-harness-digest",
		}),
	)

	// ---- 8. unexecuted observation (empty outcome) --------------------------
	expectRejection("unexecuted-empty-outcome", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow({ ...row, outcome: {} } as CorrespondenceRow, keySet)
	})

	// ---- 9. unknown outcome field ------------------------------------------
	expectRejection("unknown-outcome-field", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, outcome: { ...row.outcome, inventedVerdictFlag: true } } as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 10. wrong field type ----------------------------------------------
	expectRejection("wrong-field-type", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, outcome: { ...row.outcome, payloadPresent: "yes" } } as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 11. fabricated / empty provenance ---------------------------------
	expectRejection("fabricated-empty-provenance", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, provenance: { ...row.provenance, collector: "  " } } as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 12. missing real command in provenance ----------------------------
	expectRejection("missing-command-argv", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, provenance: { ...row.provenance, commandArgv: [] } } as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 13. invalid evidence class ----------------------------------------
	expectRejection("invalid-evidence-class", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, evidenceClass: "INSTALLED_LIVE" } as unknown as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 14. wrong schema version ------------------------------------------
	expectRejection("wrong-schema-version", () => {
		const row = controlRow(keys[0]!, "observed")
		validateRow(
			{ ...row, schemaVersion: "lri01.c2.correspondence/2" } as CorrespondenceRow,
			keySet,
		)
	})

	// ---- 15. null vs missing must NOT be conflated ------------------------
	expectVerdictRefusal("null-vs-missing-conflation", () => {
		const observed = keys.map((key) => controlRow(key, "observed"))
		const row = observed[0]!
		const withoutFailureKind: Record<string, unknown> = { ...row.outcome }
		delete withoutFailureKind.failureKind
		observed[0] = { ...row, outcome: withoutFailureKind } as CorrespondenceRow
		return compareRoster(baseExpected, observed, keys, DIGESTS)
	})

	// ---- 16. partial row set (both sides short) ----------------------------
	expectVerdictRefusal("partial-row-set-both-sides", () =>
		compareRoster(baseExpected.slice(0, 24), baseObserved.slice(0, 24), keys, DIGESTS),
	)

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


