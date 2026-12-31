# ACT-CLINEMM-IEBC-01-C9 — W0 custody and entry-subject divergence

Date: 2026-12-31
Host-authorized workspace root: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`
Disposition reached at W0: **D3 — HALT_IEBC01_C9_P0_SOURCE_CUSTODY_OR_QUALIFICATION_DIVERGENCE**
(contradictory source/receipt identity; mandated canonical qualification inputs absent from the
authorized workspace; qualification impossible without weakened guarantees or fabricated inputs).

No production file, no TWL file and no canonical qualification input was modified. No reset,
checkout, stash operation, clean, history rewrite or hook bypass was performed.

## 1. ENTRY_HEAD — observed authorized subject

| Fact | Value |
| --- | --- |
| authorized root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| branch | `main` |
| origin (fetch/push) | `git@github.com:s1onique/clinemm.git` |
| ENTRY_HEAD | `49422bd2dbc24f9935603d54c624383498662cda` |
| ENTRY tree | `049d0b9a95496478ec0a20d8875f865b8a11e83a` |
| ENTRY_HEAD commit date | 2026-12-31 15:18:23 +0300 |
| tracked + index status | clean — `git status --porcelain=v1` = 0 lines |
| stash | `stash@{0}: On main: SEP01-baseline-vscode` — preserved, untouched |
| worktrees | this worktree (main) + 4 prunable detached `/private/tmp` worktrees (`acos-base-0f9`, `ci03-absence`, `ci03-red`, `wt-bjcc04c1`) |
| Git operation markers | none (`MERGE/REBASE/CHERRY/BISECT/REVERT/HEAD.lock/index.lock` all absent) |

## 2. Declared ENTRY subject in the ACT vs. observed authorized subject

The ACT declares the authorized repository as `.../SPbNIX/clinemm-review`, `main`, HEAD
`1c8167219b84e15282365f373a72273d16212bb9`, with five native composed families
(`ESPC02`, `SDT05`, `SDT02`, `IWAD01`, `TWL-TL01`) and the IEBC C6/C7/C8 qualification material.

Observed authorized subject: `.../SPbNIX/clinemm-fourth`, `main`, HEAD
`49422bd2dbc24f9935603d54c624383498662cda`. The two identities differ in repository path
AND in commit identity. Host command authority refused every command naming
`../clinemm-review` with `authority_not_established` (explicitly "NOT a tool or system
failure"), so that declared path lies outside this task's sandbox and cannot be inspected,
reset to, or qualified.

## 3. Incumbent native composed family census (observed, not assumed)

`tools/formal-verification/status/composed-proof-family.ts` registers exactly FOUR
`ACT_LOCAL_QUALIFICATION` composed subjects:

- `ESPC02_COMPOSED_SUBJECT_ID`
- `SDT05_COMPOSED_SUBJECT_ID`
- `SDT02_COMPOSED_SUBJECT_ID`
- `IWAD01_COMPOSED_SUBJECT_ID`

`TWL-TL01` is absent: `find`/`git grep` for `*twl*tl01*` returns zero results across the
authorized tree. `IEBC` is absent from the composed registry. The ACT's expected
five-family baseline (six after adding IEBC) does not exist at this subject; the observed
baseline is four (five after a hypothetical IEBC addition). The ACT's own instruction to
"discover the actual census and conserve every incumbent family" cannot be honoured together
with its mandatory five-family conservation assertion, because the fifth family is not part
of this subject.

Accepted-receipt index (`tools/formal-verification/status/accepted-receipts.index.json`,
11 entries) contains these subject IDs, none of them TWL-TL01 or IEBC:

```
espc02.epistemic-progress-authority
sdt02.revision-safe-formatter
sdt05.exact-content-search
vtk-kernel.editor-auto-approval
vtk-kernel.local-observed-subject
vtk-kernel.local-receipt-gate
vtk-kernel.multi-target-aggregation
vtk-kernel.renewal-budget
vtk-kernel.renewal-classification
vtk-kernel.renewal-decision
vtk10.elm-obligation-eligibility
```

## 4. Mandated canonical qualification inputs — all ABSENT

The C9 fixed phase contract (F / M / X / ADVERSE) names byte-exact canonical inputs that must
be reused and preserved. None exists in the authorized workspace:

| Mandated input | Status at ENTRY_HEAD |
| --- | --- |
| `tools/formal-verification/verification/iebc01c6.exact-subject.model.dfy` | ABSENT |
| `tools/formal-verification/verification/iebc01c6.oracle.harness.dfy` | ABSENT |
| `tools/formal-verification/verification/iebc01c7.oracle.harness.dfy` | ABSENT |
| `tools/formal-verification/verification/iebc01c6.semantic-mutants.ts` (19-variant roster) | ABSENT |
| committed external `iebc01c7.x.roster.json` (27 frozen keys) | ABSENT |
| C7 `x/f04f06/F05` legacy tests | ABSENT |
| C8 measured / f04exact / f04identity / f04stale / f06boundary fixtures | ABSENT |
| `exact-subject-oracle-correspondence01.iebc01c8-adverse.test.ts` + scratch generator | ABSENT |
| `.factory/evidence/ACT-CLINEMM-IEBC-01-C{6,7,8}-*` evidence roots | ABSENT |
| C3 model as import anchor | PRESENT only at `.factory/evidence/ACT-CLINEMM-IEBC-01-C3-EXACT-BUDGET-AUTHORITY-AND-FORMAL-QUALIFICATION-CLOSURE-01/w4/iebc01c3.model.dfy` |

Evidence: `git grep -l iebc01c6` / `iebc01c7` / `iebc01c8` return zero hits; `git ls-files`
contains no `iebc01c6*`, `iebc01c7*`, `iebc01c8*` path. The only IEBC sources in the tree are
six `apps/vscode` test files:

```
apps/vscode/src/sdk/__tests__/manual-incident-evidence-budget-conservation01.iebc01.test.ts
apps/vscode/src/sdk/__tests__/incident-evidence-bounded-conservation01.iebc01.test.ts
apps/vscode/src/sdk/__tests__/configurable-incident-budget-and-critical-evidence-conservation01.iebc01-c2.test.ts
apps/vscode/src/sdk/__tests__/exact-budget-authority-and-formal-qualification01.iebc01-c3.test.ts
apps/vscode/src/sdk/__tests__/eight-mib-default-and-native-qualification-closure01.iebc01-c4.test.ts
apps/vscode/src/sdk/__tests__/durable-quota-truth-and-native-qualification-closure01.iebc01-c5.test.ts
```

Consequence: the mandated F phase (canonical corrected Dafny model + imported property-bearing
C3 model verify, `dafny audit` zero findings, compiled input-driven C7 harness), the M phase
(19 exact semantic mutant variants over that model) and the X phase (27 externally frozen
keys against the compiled oracle, including the `F06-incomplete-archive` archive-vs-capture
discriminator) cannot be executed on this subject. Authoring a new model, a new oracle, a new
mutant roster or a new 27-key roster would violate the ACT's own prohibitions (`no hand-coded
oracle substituted for compiled Dafny`, `Do not copy multi-thousand-line campaigns wholesale
or build a parallel qualification framework`, `No new oracle-only case`, canonical protected
qualification inputs preserved byte-exact) and would be fabricated qualification evidence.

## 5. Frozen production authority — PRESENT and untouched

The frozen production implementation described by the ACT is present and was not modified:

| Path | SHA-256 |
| --- | --- |
| `apps/vscode/src/sdk/incident-budget-policy.ts` | `4464885115adc976c4d86d9dd427790f5ca3b50aa06218ad1f8744d238970f80` |
| `apps/vscode/src/sdk/automatic-incident-capture.ts` | `948ccf937cda4efe51ae365d775ae555d670296bad02acdade5f06304f0a6e32` |

Both reference `CLINEMM_INCIDENT_MAX_MIB`. Production delta for this ACT: none.

Native CQ infrastructure at ENTRY_HEAD (unmodified):

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/status/composed-proof-family.ts` | `d29abb247fe97de7b4dcc89f508948281014b1eabac6f043556a783b9cf00833` |
| `tools/formal-verification/status/registrations.ts` | `bd8ec6cde81e4f10b90c5aa7e07cf8efc6dcd4612e503d6beac053aa759f5de8` |
| `tools/formal-verification/status/selective-requalify.ts` | `e74738e126a5a6ea77c5e41f551e1ac9fafb220473ab387cec4d9474e52642ea` |
| `tools/formal-verification/status/freshness-status.ts` | `d895a263ebcabfd08da4db2436103087bc2f27196e3c71b1047eb23f49379b4f` |
| `tools/formal-verification/status/accepted-receipts.index.json` | `46650b6e3ee909a84572df15faf2fa8f2fa1da7394327659b8be71787f9de0dd` |

TWL delta for this ACT: none.

## 6. PROTECTED_RESIDUE — absent at this subject, not recreated

The ACT lists residue to preserve by bounded per-file hash/mode/path/status snapshot:

- `docs/acts/ACT-CLINEMM-LRI-01-C2-FORMAL-VERIFICATION-AND-NATIVE-CQ-CLOSURE-01/`
- `tools/formal-verification/verification/lri01.fleet-readonly-assurance.dfy`
- `tools/formal-verification/verification/lri01.fleet.mutants.mjs`
- `.factory/evidence/ACT-CLINEMM-IEBC-01-C7-F05-REAL-SEAM-CORRESPONDENCE-AND-NATIVE-CURRENT-CLOSURE-01/w2/scratch/argvprobe.dfy`

Observed equivalents: **none** (no `docs/acts/*LRI-01-C2*` directory, no `lri01*` path under
`tools/formal-verification/verification/`, no C7 evidence root). Per the ACT ("If integrated
upstream already removed or committed residue independently, document real state; do not
recreate or undo it"), the real state is documented here and nothing was recreated or removed.
There is therefore no residue to preserve on this subject, and no residue delta to report.

## 7. Real residual and minimal reopen condition

Residual: the ACT's declared qualification subject (`clinemm-review` @ `1c81672...`, five
composed families, IEBC C6/C7/C8 canonical inputs) is not the host-authorized workspace
(`clinemm-fourth` @ `49422bd2d`, four composed families, IEBC evidence only as far as C3).
Custody cannot close a closed input manifest for inputs that do not exist, and the W1
"smallest genuine family-specific integration" cannot be built over absent canonical
qualification inputs.

Minimal reopen condition (any one, chosen by the operator):

1. Re-issue the ACT against the actual host-authorized subject with an explicitly reconciled
   input set — i.e. authorize the exact canonical qualification inputs that must be created
   for IEBC on this subject (Dafny model + imports, oracle harnesses, 19-variant mutant
   roster, 27-key external roster, C7/C8 fixtures), with the fabrication prohibitions lifted
   for those named new files; or
2. Grant inspection/execution authority over the declared `../clinemm-review` workspace and
   confirm `1c8167219b84e15282365f373a72273d16212bb9` as the qualifying subject; or
3. Narrow C9 to the phases actually supported on this subject (Q over the existing IEBC test
   families plus an explicitly newly-authorized qualification-input authoring work package),
   with F/M/X/ADVERSE removed from the fixed contract.

No ledger item is attested as complete; the W0 custody obligation is reported blocked with
this evidence. No native IEBC receipt, accepted-index entry, or strict CURRENT exists, and
none is claimed.
