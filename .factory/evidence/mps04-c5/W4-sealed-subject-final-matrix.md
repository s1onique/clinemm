# MPS-04-C5 W4 — sealed subject and final V1 matrix (as executed)

DISPOSITION: **D2 — MPS04_C5_BOUNDED_V1_IMPLEMENTATION_OR_QUALIFICATION_RESIDUAL**
(bounded, honest residual; see section 5). No D1 claim.

## 1. Seal subject (qualifying source)

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| QUALIFYING HEAD | `24887bb02a0f6174d8250441d38d2f1beb92baf4` |
| QUALIFYING TREE | `22a71d2303e7e85a65d88835ecd4defbea829ede` |
| Working tree at seal | clean (`git status --short` empty) |
| Session commit chain | `44ef8643b` (pre-session) -> `92833433f` -> `358cf4a13` -> `4cd60785c` -> `ef5fe009a` -> `4ac2128dd` -> `24887bb02` |

The evidence commit that follows this document is an evidence-carrier change
(`.factory/evidence/mps04-c5/*.md` only) and does NOT alter any
production/test/model/harness byte; the qualifying source identity remains the
QUALIFYING HEAD/TREE above.

Tool versions: Dafny `4.11.0` (`/run/current-system/sw/bin/dafny`); Bun `1.4.4`
(`~/.bun/bin/bun`); Node **absent from PATH** (`command -v node` ->
`NODE_NOT_ON_PATH`, cmd_my726xyx4euzqnmk) — so the only native runtime exercised
is Bun; Node is classified UNAVAILABLE (not inferred).

## 2. Formal gates on the sealed subject

| Gate | Command | Exit | Receipt |
| --- | --- | --- | --- |
| Dafny verify | `dafny verify mps04.skill-exposure-accounting.dfy mps04c3.correspondence-harness.dfy` | 0 | 58 verified, 0 errors (cmd_my72bn0zn9bk1uqd) |
| Dafny audit | `dafny audit <same>` | 0 | 0 findings (cmd_my72bn0ze8wqjmk4) |
| Correspondence | `bun mps04c3.correspondence.ts <oracle.js>` | 0 | compared=28 mismatches=0, negative controls all rejected structurally, CORRESPONDENCE OK (cmd_my72bqygxiy6abh7) |
| Mutants | `bun mps04c5.mutant-campaign.ts` | 0 | 11/11 KILLED; clean model sha `a7c4773fb9db7861e81ece7eacedc12b557f16bbcd2447db66123889704b04e9`, model-alone 49 verified 0 errors (cmd_my72btxpq2v5l9z6) |

## 3. Witness cohorts on the sealed subject

| Cohort | Command | Receipt |
| --- | --- | --- |
| SDK-core witness set | `bun run --cwd sdk/packages/core test:unit <8 files>` | 8 files / 46 tests PASSED (cmd_my72ch0lqfhzvrz4) |
| Extension witness set | `bun run --cwd apps/vscode test:vitest <13 files>` | 13 files / 49 tests PASSED (cmd_my72crmbnfxffks3) |
| Webview render/copy | `bunx vitest run CompletionOutputRow.test.tsx terminalReportFraming.test.ts` | 2 files / 69 tests PASSED (cmd_my72edebl8w72xh2) |

## 4. Repository gates on the sealed subject

| Gate | Receipt |
| --- | --- |
| Repository hygiene | PASS — 29562 tracked paths, 0 ephemeral root fixtures, 0 non-portable (cmd_my72d4jjixgyn8cm) |
| `git diff --check` | OK (cmd_my72d4jj9mc7nqqy) |
| Extension typecheck (`bunx tsc --noEmit`) | exit 0 (cmd_my72d7uc1ywicakp) |
| Dogfood feature conservation | OK — 10 switches inventoried, each enabled or justified-excluded (cmd_my72e5ck9mo7dhf5) |

## 5. Honest residual and disposition

**D2 — MPS04_C5_BOUNDED_V1_IMPLEMENTATION_OR_QUALIFICATION_RESIDUAL.**

EXECUTED on the sealed subject (real, evidence-backed): Dafny verify 58/0,
audit 0 findings; 28-case correspondence (19 historical C01–C19 + 6 V1 coverage
V01–V06 + 3 connected-receiving R01–R03) 0 mismatches with negative controls
rejecting structurally; 11/11 semantic mutants killed on the current model hash;
SDK-core 8/46, extension 13/49, webview 69 tests; repository hygiene PASS;
`git diff --check` OK; extension typecheck exit 0; dogfood conservation OK.

NOT EXECUTED / REMAINING on this sealed subject (the exact residual):

1. An individually-mapped E01–E12 evidence table keyed to one executed
   case/file per E-ID. Only a subset of E-IDs have dedicated witnesses in the
   executed sets (E03, E09, E10, E11 explicitly); E01/E02/E04/E05/E06/E07/E08/E12
   are covered by composition of the coverage / complete-window / structured /
   bounded-work witnesses but are not each individually mapped to a
   current-subject case this run.
2. W4.2 incumbent MPS01/02/C1/C2/03 (incl. hub receivers) and the affected
   terminal telemetry / promotion / fail / cancel / restore / authority /
   render / copy cohorts beyond the executed extension/webview sets; the touched
   SDK build; scoped lint/format/check; applicable native/current CQ gates.
3. W4.4 exact-subject native receipt admission (subject-bound durable receipt
   storage / current exact-subject receipts) — not performed. The evidence
   commit follows the qualifying HEAD and needs current exact-subject admission;
   no tracked manifest was rewritten to name its own SHA.

REOPEN ACTION: continue the W4 matrix on the unchanged source subject
HEAD `24887bb02`: (a) produce the individually-mapped E01–E12 table; (b) run
the incumbent MPS/CQ/lint/format cohorts and the touched SDK build; (c) perform
exact-subject receipt admission for the evidence-bearing commit.

No push, no VSIX, no GUI dogfood. No effectiveness/adherence claim. Not
live-qualified. The reduced V1 contract (direct submitted exposure measured;
trusted-user submitted exposure explicitly UNAVAILABLE in V1) is implemented
and its core source qualification gates are green on this sealed subject; the
residual above keeps the overall disposition at D2 rather than D1.
