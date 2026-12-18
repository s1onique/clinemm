# ACT-CLINEMM-TWLP-01-C1 — W1/W2 bounded experiment matrix

- ACT: `ACT-CLINEMM-TWLP-01-C1-QUANTUM-ADVANCEMENT-AND-QUALIFICATION-CLOSURE`
- Entry: branch `main`, root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`,
  ENTRY_HEAD `0769d372e9f7da3edede4a7da9095ea4db7b382e`, ENTRY_TREE `18443462a7f60671883bc10643b79aaed6eef6b5`, clean porcelain.
- Parent anchor: `fd48288cf34ba06566cb789510e8530b0085ed82` / tree `2fd6d1f7dc92636ffda2f9796c9de3f6498556e2`.
  Current HEAD is a re-commit of the parent message on a new base (`0b39a18f9`); the parent anchor is NOT a
  Git ancestor, but `progress-projection.ts` and `progress-projection.applicability-withdrawal.twlp01.test.ts`
  are byte-identical between `fd48288` and ENTRY_HEAD (empty `git diff --stat`), so the accepted causal repair is conserved.
- Protected stash: `2419b000f533af247bce3457bbfa29118e96eb35` (identical to predecessor entry).
- Parent `SHA-256SUMS` re-verified: all 4 files OK. Frozen parent evidence NOT modified.
- SUBJECT_HEAD `46187502efc5b8974ff4935a7068320a9f885bd4` / SUBJECT_TREE `43a1964b48abe01d8f3075698b7d8b010b80d1a1`.
- Runner: `cd apps/vscode && ./node_modules/.bin/vitest run --config vitest.config.ts <files>` with
  `PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"`.

## W1 — real round advancement (C1-Q01) and non-vacuity (C1-Q02)

| ID | Stimulus | Required observation | Result |
|---|---|---|---|
| C1-Q01 | `openTaskWorkLedgerBinding` -> compiled Elm -> `taskWorkLedgerProgressForSession`; propose root->[child, work]; select+verify child; `invalidateItemQualificationEvidence(child)`; select work (active owner); baseline; ONE real `coordinator.recordRound("work","round-r07-1")` (non-wrapping, limit 8) | committed charge; same session/task; `roundsUsed 0 -> 1`; `roundLimit 8`; `roundsRemaining 7`; revision progressed; obligations/settlement conserved; `settlement.status="known"`; child still in `mandatoryOutstanding` (qualification-inapplicable); `anomalies=[]` | PASS — witness `TWLP01-R07` GREEN at SUBJECT_HEAD (`c1-host-twl-suites.log`, `c1-q02-real-fixture-green.log`). |
| C1-Q02 | Bounded ablation: identical fixture, ONE real `recordRound` OMITTED, advancement assertion retained (`roundsUsed` must be `1`) | asserted advancement FAILS | PASS (non-vacuous) — mutant RED at SUBJECT_HEAD: `AssertionError: expected { status: 'known', value: +0 } to deeply equal { status: 'known', value: 1 }` (`c1-q02-mutant-red.log`; mutant source preserved at `c1-q02-mutant.test.ts.txt`, kept OUTSIDE the default suite). Restored same fixture GREEN (3/3). |
| R01 | Parent applicability-invalidation regression (preserved) | settlement `known`, no false anomaly, quantum readable | PASS at SUBJECT_HEAD. |
| R06 | Intentional teardown after withdrawal | accessor returns `undefined` (not stale) | PASS at SUBJECT_HEAD. |

Seam rationale: `invalidate_qualification_evidence` preserves `Verified` state and sets `qualificationApplicability = NotApplicable`
(the child becomes `effectivelyOutstanding` but is `isDisposed`, so the kernel refuses to charge the disposed child).
The round is therefore charged to the separate open `work` item after `selectItem("work")`; setup never requalifies `child`.

## W2 — singular rule-6 anomaly emission (C1-Q03)

Rule 6 keeps the readable-count guard and the three aggregate feasibility bounds (`D>N`, `O>N`, `D+O<N`); the three separate
`anomalies.push("obligation_counts_do_not_conserve")` calls are replaced by ONE combined predicate and one push.

| ID | Fixture class | Expectation | Result |
|---|---|---|---|
| C1-Q03a | feasible overlap `D+O>N`, each bucket bounded (`N=4,D=2,O=3`) | no rule-6 anomaly; valid measurement | PASS |
| C1-Q03b | `dispositions>N` only; `outstanding>N` only; `D+O<N` (three separate fixtures) | rule-6 code present exactly once in each | PASS |
| C1-Q03c | `dispositions>N` AND `outstanding>N` simultaneously | exactly once | PASS (exactly one) — see cardinality nuance below |
| C1-Q03d | exactly partitioned valid counts | valid behavior preserved (`ratio 0.5`, `percent 50`) | PASS |
| C1-Q03e | unreadable participating count (`outstandingCount` deleted) | no imputed zero, rule 6 skipped, no false measurement | PASS |

### C1-Q03c cardinality nuance (honest evidence classification)

`deriveTwlProgress` returns `anomalies: freezeList([...new Set(anomalies)].sort().slice(0, TWL_PROGRESS_MAX_ANOMALIES))`.
The incumbent `new Set(...)` dedupes the RETURNED array, so the pre-C1 three-push implementation's duplicate internal push is
NOT observable at the production-projection output layer. Ablation on the committed tree (`c1-q03c-old-threepush-ablation.log`):
the OLD three-push source still passes the Q03 suite (15/15) because the output is deduped. Therefore:
- output-observable RED for Q03c is NOT REPRODUCIBLE under the incumbent dedupe;
- the W2 change removes the duplicate emission at source (three push sites -> one combined predicate + one push);
- Q03c GREEN (exact count === 1 through the production projection) is qualified; RED is source-observable only.
