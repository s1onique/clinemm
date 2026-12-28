# MPS-04-C6 W4 — sealed subject, executed gates and exact-subject admission

## 1. Custody and subject identity

| Fact | Value |
| --- | --- |
| Root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Origin / branch | `git@github.com:s1onique/clinemm.git` / `main` |
| ENTRY HEAD (W0) | `b22a55338db010ecf6d0ca9a9089e98a615e3ec2` |
| W1/R01 commit | `aa53a44b44a8adc6d4e56d415011dc2c2f0549b2` |
| **QUALIFYING SOURCE HEAD** | `30e74c897fb10ab07bb46ac26eb106ce95db61f2` |
| **QUALIFYING SOURCE TREE** | `11ec208a9766d543205042f8d8698a15894f8c6c` |
| Working tree at seal | clean (`git status --porcelain` empty) |
| Protected stash | `stash@{0}: On main: SEP01-baseline-vscode` preserved untouched |
| Native runtime | Bun `1.4.4` (`~/.bun/bin/bun`); `node` **absent from PATH** (`command -v node` exit 1, `cmd_my7681z30hhezio0`); `bun` also absent from PATH (`command -v bun` exit 1) — invoked by absolute path. Dafny `4.11.0` (`cmd_my7681z34636bcsv`) |

Sealed source delta (`git diff --stat HEAD~1 HEAD`, 8 files, +1307 / -13):

- `apps/vscode/src/sdk/__tests__/mps04c3-i4c-complete-window.test.ts` (stale C5 expectation now asserts the conserved observed-partial window)
- `apps/vscode/src/sdk/__tests__/mps04c3-i5-e10-paired-differential.test.ts` (blocked/never-settling observer + N10 case)
- `tools/formal-verification/verification/mps04.skill-exposure-accounting.dfy` (C6 conservation obligations)
- `tools/formal-verification/verification/mps04c3.correspondence-harness.dfy` (EmitConservation, P01–P06)
- `tools/formal-verification/verification/mps04c3.correspondence.ts` (conservation row family + production conservation producer)
- `tools/formal-verification/verification/mps04c6.admission-gate.ts` (fail-closed gate, N01–N10)
- `tools/formal-verification/verification/mps04c6.mutant-campaign.ts` (13 mutants + mapped MC6-03)
- `tools/formal-verification/verification/mps04c6.production-probe.ts`

W1/R01 production conservation itself landed one commit earlier in
`aa53a44b44a8adc6d4e56d415011dc2c2f0549b2`.

Evidence-carrier commit: this commit adds **only** `.factory/evidence/mps04-c6/*`
(three Markdown files and the sealed-subject gate receipt). It changes no
production, test, model, harness or fixture byte; `admission-gate-receipt.json`
is bound to the QUALIFYING SOURCE HEAD/TREE above, and a renewed gate run on the
evidence-bearing HEAD supplies the CURRENT-subject admission (section 5).

## 2. Formal and admission gates on the sealed subject

Machine-readable receipt: `admission-gate-receipt.json` (`pass: true`).

| Gate | Result |
| --- | --- |
| Dafny verify (model + harness) | exit 0, 66 verified, 0 errors |
| Dafny audit | exit 0, 0 findings |
| Translate + compiled oracle | exit 0, 34 rows |
| Production producer | exit 0 |
| Comparator | ok=true, compared=34, mismatches=0 |
| Boundary trace | producer = handoff = receiver (433 chars each) |
| Non-interference witness (E10) | exit 0, 5 passed, 0 failed |
| Baseline admission | `admitted=true`, `conditions=[]` |
| Negative controls N01–N10 | 26/26 rejected at intended predicate |
| Semantic mutants | 13 KILLED + MC6-03 mapped to M03, `CAMPAIGN OK` (`cmd_my764dh8nl7i1ywf`) |

## 3. Executed test cohorts on the sealed subject

| Cohort | Requested -> run | Result | Receipt |
| --- | --- | --- | --- |
| Extension MPS04 (14 files) | 14 -> 14 | 56 tests PASS | session run |
| Extension terminal-telemetry | 11 -> 11 | 91 tests PASS | session run |
| SDK-core `test:unit mps` (MPS01/02/02-C1/02-C2/03 + MPS04) | 12 -> 12 | 95 tests PASS | `cmd_my7652o5ad6dh13d` |
| SDK-core `test:unit skill-exposure` | 2 -> 2 | 27 tests PASS | `cmd_my765o0sd0d48xhc` |
| Webview render/copy | 2 -> 2 | 69 tests PASS | `cmd_my7668tjvgzp0fy9` |

## 4. Repository, build, typecheck and hygiene gates

| Gate | Result | Receipt |
| --- | --- | --- |
| `bun run build:sdk` (touched SDK build, not VSIX) | exit 0 | session run |
| `apps/vscode` extension typecheck (`check-types`) | exit 0 | session run |
| Dogfood feature conservation (`scripts/check-dogfood-feature-conservation.ts`) | OK, 10 switches inventoried | session run |
| Repository hygiene (`factory/scripts/check-repository-hygiene.ts`) | PASS — 29585 tracked paths, 0 ephemeral root fixtures, 0 non-portable | `cmd_my7668tje5cvw01s` |
| `git diff --check HEAD~1 HEAD` | clean | `cmd_my762e4ecweler3e` |
| Scoped biome lint (`apps/vscode`, 2 changed test files) | 0 errors | `cmd_my763468ql4356q3` |
| Scoped biome format (`apps/vscode`, same 2 files) | 0 fixes needed | `cmd_my764vgbdpxfgy43` |

Note on lint/format coverage: the extension's own `bun run format --changed
--since main` reported `Checked 0 files` because the changes were already
committed (no working-tree delta), so the explicit two-file lint and format
runs above supply the real file coverage. `tools/formal-verification/*.ts` are
outside the repository's biome lint scope (`sdk/ apps/cli/ apps/cline-hub/
apps/examples/`); pre-existing files there report style diffs under a
direct check, so no broad reformat was performed.

## 5. Exact-subject closure (no self-referential commit)

Three identities are distinguished:

1. **Qualifying source subject** — `30e74c897fb10ab07bb46ac26eb106ce95db61f2`
   / tree `11ec208a9766d543205042f8d8698a15894f8c6c`. All production, model,
   harness, test and runner changes were executed here; the in-repo receipt
   `admission-gate-receipt.json` is bound to exactly this HEAD/TREE and to the
   model/harness/runner/roster/oracle digests listed in
   `W3-formal-mutants-correspondence.md`.
2. **Evidence-carrier commit** — the commit carrying only
   `.factory/evidence/mps04-c6/*` (three Markdown files + the sealed receipt).
   It touches no source, model, harness, test or fixture byte.
3. **Final / CURRENT subject** — the evidence-bearing HEAD. Because the
   admission gate binds the live `HEAD` and `TREE` it runs against, the CURRENT
   admission is renewed **after** this evidence commit and its receipt is cited
   in the ledger attestation and the terminal account rather than written back
   into the repository (writing it back would advance HEAD and name its own
   predecessor). No tracked manifest is committed to name its own future SHA,
   no path is arbitrarily excluded, and no mandatory policy is changed.

The renewed run must re-derive the same model/harness/runner/roster/oracle
digests (byte identity) and pass every gate for the final HEAD to be admitted;
if it did not, the disposition would be D2 with that exact command and error.

## 6. Honest limits

- Witnesses are SYNTHETIC_REAL (scripted model/adapter over real seams), not
  LIVE; no effectiveness, adherence or provider-consumption claim.
- Trusted-user submitted exposure remains explicitly UNAVAILABLE in V1
  (`NO_USER_MESSAGE_HANDOFF_PROVENANCE`); this is a contract boundary, not a
  missing qualification gate.
- Native runtime for the compiled correspondence artifact is Bun; `node` is not
  on PATH in this environment.
- No push, no VSIX, no GUI dogfood were performed.


