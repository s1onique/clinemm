# W4b — executable correspondence (compiled oracle ↔ production-seam capture ↔ strict comparator)

ACT: ACT-CLINEMM-ALM-02-C2-LIVE-DOGFOOD-APPROVAL-FRICTION-RECOVERY-AND-EXECUTABLE-QUALIFICATION-01
Subject: committed qualifying HEAD `23ae6d70ca081a59035418191cf2b3b71d0616df`
tree `c16bf43d709f7e40dde3d171115e05da9304828f`
Receipt: `w4/correspondence-receipt.json` (written by `alm02c2.correspondence-run.ts`)

## Three independent children

| Child | Executable | Invocation | Exit | Emissions |
| --- | --- | --- | --- | --- |
| Compiled oracle | `dafny` | `dafny run --target:py tools/formal-verification/verification/alm02c2.correspondence-harness.dfy` | 0 | 9 rows |
| Production-seam capture | `bun` | `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/alm02c2.w3.paired-panel.test.ts` | 0 | 13 rows |
| Strict comparator | `bun` | `bun tools/formal-verification/verification/alm02c2.correspondence-run.ts` | 0 | — |

The capture child imports no oracle: it drives the real registered seam
(`evaluateCommandToolApprovalWithPlan` → `composeLearnAdmission` → coordinator →
receiving) through the incumbent W3 witness and emits its own
`[alm02c2-w3-row]` JSON rows. The oracle child computes its rows from the
verified Dafny relations only.

## Roster (frozen before the comparison; 13 declared occurrences)

- E roster (8 keys, oracle field comparison): F01.semicolon, F01b.andand,
  F07b.root-exact, F07g.glob, F03, F04, F06, F05.
- Runtime-only keys (5 keys, T validation only): F07.exact, F02, F08.neutral,
  F09.off, F09.revoked.
- Protected keys (V5): F07g.glob, F03, F04, F06, F05.
- Avoidable-zero-card keys (V6): F01.semicolon, F07b.root-exact.

F07.exact is runtime-only because the operator in that fixture confirmed the
card (operatorActions=1, starts=1) — an operator-confirmed start is not an
autonomous one and is outside the model's `Starts` relation. It is still
captured and T-validated, and V2/V4 still constrain it.

## Normal pass

`exact_match` — 8 E keys × 4 E fields = 32 field comparisons; 13 captured
rows × 11 T fields = 143 T validations; declared = captured = 13; oracle 9.

E fields: shadow (decisionKind), admitted (learnDisposition), cards, starts.
Observed: F01.semicolon allow/false/0/1; F01b.andand allow/false/0/1;
F07b.root-exact ask/true/0/1 (`learn_admitted`); F07g.glob ask/false/1/0;
F03 ask/false/1/0; F04 ask/false/1/0; F06 ask/false/1/0; F05 ask/false/1/0.

## V relations (over actual observed rows, not oracle copies)

V1 admitted ⇒ 0 cards; V2 0 cards ⇒ admitted or allow; V3 carded row never
admitted; V4 a carded row may start only as many times as the operator
approved; V5 protected keys keep 1 card / 0 starts / ask; V6 avoidable keys
keep 0 cards / 1 start / delivered true.

## Sensitivity controls (10 declared, 10 rejected with their intended first cause)

| Control | Intended first cause | Observed |
| --- | --- | --- |
| child_nonzero_exit | child_nonzero_exit | ✓ |
| duplicate_json_property | duplicate_json_property | ✓ |
| duplicate_row | duplicate_row | ✓ |
| missing_row | missing_row:F01.semicolon | ✓ |
| extra_row | extra_row:ZZZ.extra | ✓ |
| wrong_type | wrong_type | ✓ |
| missing_field | missing_field:delivered:F03 | ✓ |
| wrong_admitted | e_admitted_mismatch:F07b.root-exact | ✓ |
| false_card_counter | e_cards_mismatch:F07g.glob | ✓ |
| false_start_counter | e_starts_mismatch:F03 | ✓ |

## Guard-necessity ablation

Guard `duplicatePropertyGuard` (top-level decoded duplicate-property rejection)
on the predeclared violating case `duplicate_json_property`.

- Ablated (`duplicatePropertyGuard: false`): case **survives** — cause `exact_match`.
- Restored (repository bytes, unchanged): rejected again with
  `duplicate_json_property`.

Comparator source bytes were never modified (sha256 of the comparator is bound
in the receipt); the ablation toggles exactly one guard in-process.

## Bound inputs (sha256 worktree + Git blob recorded in the receipt)

oracle harness, model, manifest, runner, W3 witness,
`structured-command-risk.ts` (sha256 `1ce650d1…`, W2-attested), and
`path-authority-evidence-builder.ts` (sha256 `04060195…`, W2-attested).

Production bytes in the commit are byte-identical to the W2-attested hashes
(verified after the husky/biome pre-commit hook ran).

## Honest limits

- Synthetic-real production-seam panel only: LIVE=NOT_OBSERVED, OS_STARTS=NOT_OBSERVED.
- The capture child is the W3 witness; the correspondence receipt renews the
  W3 measurement on the committed bytes.
- Host executable gates remain a separate W5 obligation.
