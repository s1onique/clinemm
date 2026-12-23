# TERMINAL REPORT — ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01

```
ACT_ID=ACT-CLINEMM-AA-05-19-DHP-DOGFOOD-REPOSITORY-INSPECTION-01
TERMINAL_DISPOSITION=D2 AA05_19_PARTIAL
LQA_TART_DEPENDENCY=NONE
VSIX_BUILD=NOT_BUILT (operator owns packaging)
```

## W0 — COHORT FREEZE AND DENOMINATOR

- Designated development checkout `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`,
  entry HEAD `f2197c3bb859e2ade9b4b08ffe6876a8df929ff7`, tree
  `59a157bc97eeb46278a07098d0a308fdbb3a9cb0`, branch `main`, clean.
  The operator's sibling packaging checkout was NOT inspected.
- **Frozen predecessor preserved byte-identically**: AA-05-16 `w0/workload-ledger.json`
  SHA-256 `b13cbb0ddff018a910ff30f22699d9e657b04bdb62ab8e3ea124f7083df39239` (55 rows),
  verified by digest before use; its rows are carried as JSON values, not re-derived or edited.
- Successor ledger `w0/workload-ledger.json` (from `w0/build-ledger.py` + `w0/cohort-o.roster.json`):

| cohort | rows |
| --- | --- |
| I | 7 |
| J | 7 |
| K | 25 |
| L | 5 |
| M | 5 |
| N | 6 |
| **O (new: O01..O05)** | **5** |
| **positive occurrence denominator** | **60** |

- Cohort O is **trace-bound**: the DHP-03-05 dogfood session `1798022323847_ieng2`
  (`/Volumes/UserData/Users/chistyakov/.vscodium-clinemm/cline-data/sessions/`) was read
  read-only; exact request bytes were recovered for all five occurrences and are bound by
  content digest (roster + ledger record `request_bytes`/`request_bytes_sha256`).
  Governing decision and publication identity remain `UNAVAILABLE_FROM_TRACE` — the trace
  contains the request, not the decision.
- Supporting observations (excluded from the denominator): SO1 = the later zsh no-match
  diagnostic for `.git/*.lock` (an EXECUTION DIAGNOSTIC, not an approval decision);
  SO2 = completed commands visible in adjacent cards.

## W1 — FIVE-ROW SCOREBOARD (source domain; original shell vs authorized typed workflow)

| key | objective | original shell decision | original shell admitted | publications | invocations | terminal | authorized typed workflow | typed admitted | material count/expected | material equal |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| O01 | repository custody snapshot | Ask (`host_mode_all_opaque_authority_indeterminate`) | false | 1 required | 0 | NOT_OBSERVED (not admitted) | production `readGitSnapshot` + file-index lock/marker absence | true (read class) | 6/6 | YES |
| O02 | DHP evidence + C6 artifacts | Ask (same source) | false | 1 required | 0 | NOT_OBSERVED | production file index + name filter | true | 3/3 | YES |
| O03 | DHP-02-C6 evidence directory | Ask (same source) | false | 1 required | 0 | NOT_OBSERVED | file index directory inventory + bounded structured inspection | true | 3/3 | YES |
| O04 | DHP-03 + related ACT dirs | Ask (same source) | false | 1 required | 0 | NOT_OBSERVED | file index + `DHP-03` filter | true | 1/1 | YES |
| O05 | runtime-host test inventory | Ask (same source) | false | 1 required | 0 | NOT_OBSERVED | file index + workdir prefix + `.test.ts` filter | true | 2/2 | YES |

- **Original-shell admissions = 0 of 5.** All five exact shell shapes are CORRECT asks: they
  are opaque shell compositions and the frozen AA-02-C2 mode-ALL policy refuses them. Under
  an effective task-scoped ALL only a determinate non-composed command reaches
  `host_mode_all`; a path-bearing R0 command without host realpath evidence also stays ASK.
- **Authorized typed/structural workflow admissions = 5 of 5**, each materially complete and
  equal to independently declared expectations (defined before observation) on an inert fixture.
- A typed result is NOT proof that the original shell string was allowed, and the reformulation
  delivery is not counted as a completed workflow.
- Raw phase writes and distinct committed waits are reported separately: distinct committed
  waits remain **UNKNOWN** (no occurrence-identity instrumentation).

### PRODUCTION_DELTA = NONE

No production source file was changed. The defect condition of the ACT ("a redundant approval
or incorrect result reproduced for an operation already authorized") was NOT reproduced:
the five requests are not authorized by the incumbent policy (correct ASK), and the
already-authorized read-class surface already supplies the material facts complete and equal.
Consent requirements were conserved; no approval default, containment, filesystem permission,
PATH or toolchain configuration was changed.

## W2 — MANDATORY FORMAL QUALIFICATION

- Additive model `tools/formal-verification/verification/aa0519c1.dhp-repository-inspection.dfy`:
  H1 occurrence conservation (55+5=60, collapse loses one), H2 material-result accounting
  (admission/publication/invocation/completeness distinct; count equality required),
  H3/H4 bounded inspection + truthful absent/error/truncated, H5 authority conservation
  (task ALL + opaque = Ask; read class = readFiles consent, fail-closed),
  H6 guidance/admission/completion distinction. Non-vacuity witnesses included.
- **`dafny verify` → 37 verified, 0 errors** (`w2/dafny-verify.log`); **`dafny audit` → 0 findings**
  (`w2/dafny-audit.log`); no assume/axiom.
- Semantic mutants (`w2/make-mutants.py`, `w2/mutants.log`): m1 4 errors, m2 1, m3 1, m4 3,
  m5 1, m6 3 → **6/6 rejected**; base re-verified 0 errors.
- Oracle `aa0519c1.correspondence-harness.dfy` compiled (`--target:py`) and executed
  → `w2/oracle-rows.txt` (8 required rows + 10 model-only witnesses).
- Independent comparator `w2/compare-rows.py` against `w2/observed-rows.json` emitted by the
  real-seam witness: **CORRESPONDENCE_PASS**, 8 required keys, missing/extra/duplicates/
  mismatches/missingFields all empty, **7/7 sensitivity controls detected**
  (`w2/correspondence-receipt.json`).

## W3 — DELIVERY AND GATES

- Focused witness `apps/vscode/src/sdk/aa0519c1.dhp-dogfood.repository-inspection.witness.test.ts`
  (real production seams, inert fixture): **12/12 passed, EXIT 0** (`w3/witness-five-occurrences.log`).
- Affected predecessor seams (fresh): aa0516c1 six-workload, aa0515 composition-reformulation,
  aa0512 five-occurrence, toolchain-readiness-diagnostic, aa0515c1 delivery-transition →
  **5 files, 43 tests passed, EXIT 0** (`w3/regression-affected-seams.log`).
- Compiler coverage: the new witness is excluded from the base `apps/vscode/tsconfig.json`
  (deep-relative production import → TS6059, same justified policy as AA-05-16) and INCLUDED in
  `apps/vscode/tsconfig.c2-4-c-bridge.json` so it has real compiler membership
  (`w4/gate-typecheck-bridge.log` → OK, 4 diagnostics match the frozen baseline).
- Gates (on the qualifying subject):
  - repository hygiene `bun factory/scripts/check-repository-hygiene.ts` → **EXIT 0**
    (`w4/gate-repository-hygiene.log`).
  - extension typecheck `tsc --noEmit` → **EXIT 0** (`w4/gate-extension-typecheck.log`).
  - canonical `bun run vscode:prepublish` → **EXIT 0** (`w4/gate-vscode-prepublish.log`),
    after the prerequisite `bun run build:sdk` (EXIT 0, `w4/prereq-build-sdk.log`).
    `sync-parser-helper` rewrote the tracked parser-helper binaries during the gate; those
    unrelated rebuild artifacts were restored to the committed bytes (documented, not silent).
  - `tools/formal-verification/qualify.sh --adversarial` → **QUALIFICATION_VERDICT=PASS
    RESULT=PASS** (`w4/gate-vtk-qualify-adversarial.log`).
- Evidence manifest: `SHA256SUMS` (verified at the committed subject).

## NATIVE / LIVE STATUS AND OPERATOR HANDOFF

- NATIVE: NOT PERFORMED. LIVE: NOT OBSERVED. VSIX: NOT BUILT (operator owns packaging).
- Source domain: five occurrence objectives independently established through the authorized
  real production seams, material equality and conservation proven, formal/audit/correspondence/
  gates PASS. Original shell approval and typed equivalence are separately reported; no claim
  of live qualification is made.

## REMAINING ROWS AND EXACT OPEN PREREQUISITE

| key | open prerequisite |
| --- | --- |
| O01..O05 | the ORIGINAL SHELL request remains an operator consent card (correctly ASK: opaque composition under task-scoped ALL); a live/native observation of the installed runtime is operator-owned and was not performed; distinct committed waits are UNKNOWN without occurrence-identity instrumentation |

No fabricated improvement is claimed. The denominator rose 55 → 60 with five new trace-bound
occurrence rows; original-shell admissions remained 0 and the five material objectives are
established in the authorized source domain only.

