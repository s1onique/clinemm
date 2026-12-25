# ACT-CLINEMM-OPD-01-C9-C1-CONTINUATION-13 — implementation-first correspondence (partial)

Date: 2026-12-25
Disposition: **D2 — OPD01_C9_C1_CONTINUATION13_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED**
Classification: qualification only. **PRODUCTION_DELTA=NONE.**
Root attestation: **NOT attested** (D2 forbids root attestation).

## 1. Entry custody

Entry subject (observed): `HEAD b9a689feb657c878d8055980d0b91cbf23d11eb6`,
`TREE 28b610f59e9f59085cfd06071b8e1d69120dfd8b`, branch `main`,
origin `git@github.com:s1onique/clinemm.git`, `git status` clean.
Protected stash `SEP01-baseline-vscode` and the four inherited prunable worktrees
preserved untouched. All nine ACT-declared critical input SHA-256 identities
matched exactly (`evidence/c13-w1-custody.log`, `evidence/c13-w1-identities.log`).
No historical commit was rewritten and no predecessor evidence was edited.

## 2. MILESTONE 1 — the four missing corrected comparisons (delivered)

Gap closed inside the incumbent C11 witness (the one authorized C13 successor
change): `apps/vscode/src/sdk/__tests__/opd01c9c1c11.ordinary-q5-correspondence.test.ts`.
Input blob sha256 `494e4981a41e52849130d33ee8aef0f4bcb830aecd28333546dea90a01420859`
is retained in Git history; the historical bytes were not copied into a new
testbed.

Implemented:

1. `F6_3_DEPOSIT_INTERRUPTED` (A2b) added to the corrected roster.
2. `F6_10_SUPERSEDE_GENERATION` (A2d) added to the corrected roster. A2b and
   A2d observations are kept in **separate trace maps** (`traces[scenario]`),
   so a shared generic row id can never overwrite another trace.
3. `runOrdinaryQ5Scenario()` now takes a REAL pre/post boundary snapshot at the
   retain call and records `F6_8C_RETAIN_ORDINARY_BLOCKER`.
4. The same function takes a REAL pre/post snapshot at the repeat
   re-evaluation and records `F6_8B_DUPLICATE_RELEASE_NOOP`.
5. The six pre-existing corrected comparisons are conserved, and row identity /
   cardinality are consolidated into ONE strict roster of ten
   (`C11_CORRECTED_ROSTER`). An entry counts only when the real observed row and
   the compiled expected row both exist, both validate against an independent
   mandated-field schema, the comparator actually executes, and it passes.

The comparator compares the 13 load-bearing fields, the real pre/post phase /
marker / cause, and the **stamp no-write/change relation** — the model `stamp`
is the C8/C10 raw publication stamp while production `seq` is the shared minter
sequence, so the two integers are never equated; the relation is compared against
the publications the production tracker actually committed inside the step, with
`seq` recorded as raw evidence (monotonicity and advance-on-release asserted).

Expected rows come from a FRESH compiled oracle receipt supplied at run time
(`OPD01C9C1C13_C11_RECEIPT`), produced by a gate-owned driver
(`tools/formal-verification/verification/opd01c9c1c13.c11-oracle-receipt.sh`)
that builds into a fresh private scratch and runs Node with the incumbent
`NODE_PATH` resolution. Absent / stale / mismatched input fails closed; there is
no fallback to a global scratch path or to the committed fixture. The committed
C11 fixture is a conservation diagnostic only.

### 2.1 The preserved RED and the one bounded correction

The first corrected run produced a genuine, preserved RED: 10 compared, 8 passed.

```
C11_F6_5_RELEASE_INTERRUPTED_RESUMABLE_CORRECTED.postCause expected "unavailable" observed "execution_stagnation_exhausted"
C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.preCause          expected "unavailable" observed "execution_stagnation_exhausted"
C11_F6_6_DUPLICATE_RELEASE_NOOP_CORRECTED.postCause         expected "unavailable" observed "execution_stagnation_exhausted"
```

Cause and `ReleaseContext` are **free model inputs**. The frozen C11 harness
instantiated the release cause as `C3.Unavailable` for every release row, while
the REAL production release writer
(`session-event-turn-complete-interrupted-resumable`) commits the interrupted
terminal's own cause — observed at the real seam as
`execution_stagnation_exhausted`. A free constant standing in for an observed
input is not a correspondence, so ONE bounded qualification-model correction was
made, in a **versioned C13 successor harness**
(`tools/formal-verification/verification/opd01c9c1c13.harness.dfy`, sha256
`6a8ded5598f80036a5ea3c5caba663d068a073b439dc19b0898a8a0fd59e8cc4`):
`ObservedInterruptedReleaseCause := C3.StagnationExhausted` is projected into the
interrupted-release input. Nothing else changed; the frozen C10 model
(`090c498e…`) and the frozen C11 harness (`92abb3a4…`) are byte-unchanged. The
three differing fields are declared explicitly in the comparator
(`C13_DECLARED_CAUSE_CORRECTION`); any other divergence from the C11 fixture is
a conservation problem.

This is a qualification-model input-projection defect, **not** a production P0:
production behaviour (preserving the interruption cause on a resumable release)
is legitimate.

### 2.2 Milestone 1 result (final bytes)

Fresh C13 oracle: `dafny build --target:js` exit 0, Node exit 0, compiled JS
sha256 `d250bd9758d6d33e7c4eb4cbdb8e71b77fb04e4a3c56ee105a57e8e122bc59c6`
(172818 bytes), 10 rows emitted. Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 in the
pinned nix shell, `observed NODE_PATH=<repo>/tools/formal-verification/node_modules`.

```
OPD01C9C1C13_ROSTER={"required":10,"executed":10,"compared":10,"passed":10,"skipped":0,
                     "duplicateIds":[],"duplicateObservations":[],"extraOracleIds":[]}
OPD01C9C1C13_MISMATCHES=[]
OPD01C9C1C13_MALFORMED=[]
Tests  1 passed | 55 skipped (56)   ROSTER_EXIT=0
```

Evidence: `evidence/c13-w1-strict-roster-green.log`,
`evidence/c13-w1-oracle-receipt.json`,
`evidence/c13-w1-oracle-raw-stdout.txt`,
`evidence/c13-w1-oracle-build-run.log`. The RED transcript is preserved in
`evidence/c13-w1-strict-roster-red-transcript.md` with honest classification:
the raw RED log file was removed by a scratch reset and the text is transcribed
from the session output of that run.

Lint / diff: targeted Biome check on the changed qualification TS reports **zero
error diagnostics**; `git diff --check` exit 0.

## 3. NOT delivered — exact reopen

Milestones 2, 3 and 4 are **not** delivered and no claim is made about them:

- remaining real-seam F1/F3/F4/F5/F6/P1 discriminators and the writer-based
  publication classifier, the inherited F2 conservation, the F6 completion
  barrier roster;
- the fresh mandatory `dafny verify` **and** `dafny audit` of the final closure,
  final compiled-oracle identity binding (transitive include closure, roster,
  driver, toolchain), and the M1/M2/M3/M4 + inherited mutant revalidation with
  restore;
- the corruption controls (stale source/JS/receipt, raw-parsed divergence,
  rowOrder, extra/missing/unknown/duplicate/partial/skipped) and restore GREEN;
- the canonical scoped native VTK receipt for
  `opd01-canonical-adversarial-gate` with `gate/kernels.ts::OPD_TARGET`
  extension, and the affected bound-CQ exact-source renewal (the OPD native
  scope binding remains deliberately **UNBOUND**);
- the two host gates (`bun factory/scripts/check-repository-hygiene.ts`,
  `cd apps/vscode && bunx tsc --noEmit`) — deliberately NOT consumed while
  engineering work remains;
- ledger settlement of the ACT.

Next smallest exact reopen: extend the same strict-roster comparator to the
Milestone-2 real-seam discriminators (starting with the writer-based publication
classifier and the F6 completion-barrier roster), then the final verify+audit
closure.

Artifact qualification: NOT_EXECUTED_OPERATOR_OWNED.
Live qualification: PENDING_OPERATOR.
No VSIX, packaging, installation, push or live validation was performed.


---

## Milestone 2 addendum — delivered increments (D2 partial)

The Milestone-1 snapshot above is **superseded for delivery accounting** by the
increments below. All are qualification-only (`PRODUCTION_DELTA=NONE`), all are
committed on the `main` C13 line above the entry subject
`b9a689feb657c878d8055980d0b91cbf23d11eb6`, and each was executed GREEN in this
subject before commit. The `evidence/` directory (not this narrative) is the
receipt surface; every log named below is committed and hashed in
`SHA256SUMS`.

### Implemented discriminators

| Commit | Increment |
| --- | --- |
| `1dad6832f` | Authoritative **writer-derived** publication classification: `controller-cancel-task` resumable is an independent CONTROL (never a settlement), an unknown writer fails closed as `UNCLASSIFIED` and is never absorbed, the observed interrupted-release writer is registered from real-seam evidence, and P1 publication multiplicity is computed over the real traces with effective and raw counts kept separate plus per-occurrence multiplicity (distinct occurrences diagnostic only). |
| `47cbded6a` | **F4** real terminal-phase authority roster — `awaiting_followup` / `resumable` / correlated error each with its own observed writer and occurrence; the genuine error settlement is warranted by the real run-failed translation, never inferred from a phase label. |
| `75cc69e06` | **F3** terminal-admission rejection-before-mutation — stale/mismatched, foreign and missing terminals leave translator, marker, running, phase, cause, authority and publication state unchanged; a matching admitted genuine terminal is the positive control that does mutate. |
| `35fd0ed91` | **F5** stateful A→B→C legal activation/bind/settlement chain on ONE controller (distinct generations/owners): duplicate current authentic terminal, repeated marker re-evaluation and stale old authentic terminals each add no effective publication; a distinct-occurrence positive control does. |
| `3dd8376d8` | **F1** pending-start activation launching NO runtime (trusted activation observed before committed streaming/dispatch), genuine successor bind plus own-occurrence settlement, non-owner start cannot bind. |
| `47e195e0c` | **F1** steer leg through the REAL `PendingPromptsController.enqueue` + `consumeSteer` (`pending_prompt_submitted` supersedes into pending-start with ONE streaming CONTROL write, no owner, no runtime launch). |
| `2cd5ccb7a` | **F6** source-ordered release-branch discrimination from OBSERVED release-context inputs (scope → generation → authority → blocker): retain decided at branch 8, obsolete discard decided at branch 6 before the blocker; unobserved jobs/containment predicates are reported honestly and never supplied. |
| `ea1947fbc` | **F6** completion-barrier control on the real seam (no completion request ⇒ zero publications), kept distinct from the Q5 deferred-continuation release. |
| `6acfabf7d` | **F6** completion-barrier roster inside the incumbent `w3b-c` witness (requested-only = 0 applied settlements; independently applied = 1; same-occurrence repeat adds none; no-request control = 0). |
| `fb6e7348f` | Register the observed independently-applied Completed writer (`session-event-turn-complete-completed`) in the shared writer-derived classifier and assert the applied settlement authority by writer identity. |
| `95f99a895` | Strict fail-closed contract roster for the four `C13_VCC03I` rows (exact required id set, no missing/extra/duplicate row, every mandated field a non-empty string). |
| `aa2c5b7a5` | **F6** completed-marker **SURVIVED** provenance row — the Q5 marker is observed PRESENT before the authoritative completed commit and still PRESENT after it on the same harness, with the observed writer and commit/submission evidence. Survival is proven by before/after provenance, never by the phase label. |
| `d260fc8ae` | **F1** fresh reused-controller `initTask` leg inside the incumbent C7 witness — S7 abandoned-operation fence conserved (authority/boundary/occurrence unchanged, 0 send delta, the abandoned intent settles `undefined`) and the S8 current positive control proceeds, genuinely distinct from A and B. |
| `7d9a0d933` | Fail-closed **strict roster counts** on both new C13 observer rows: `OPD01C9C1C13_SURVIVED_ROSTER` and `OPD01C9C1C13_F1_ROSTER` each report `required=executed=compared=passed=1` with empty missing/extra/duplicate lists. |
| `d0106003e` | **Milestone 1** (see above): the four missing corrected C11 comparisons and the strict 10-row roster, 10/10/10/10. |


### Conservation evidence (executed, captured)

- `evidence/c13-w2-c13-filtered-tests.log` — the C13 filtered suite through the
  incumbent `vitest.config.opd01c9c1c11.ts`: `Tests 11 passed | 55 skipped (66)`,
  exit 0.
- `evidence/c13-w2-inherited-c3c9-f2-route.log` — the inherited C3–C9 route
  (`vitest.config.opd01c9c1c3.ts`) unmodified: 8 files, 51 tests, exit 0.
- `evidence/c13-w2-inherited-c7-f2-26row-route.log` — the inherited F2 route
  (`vitest.config.opd01c9c1c7.ts`): `OPD01C9C1C7_COMPARED_ROWS=26`,
  `OPD01C9C1C7_ROSTER_PROBLEMS=[]`, `OPD01C9C1C7_IDENTITY_PROBLEMS=[]`, 54 tests,
  exit 0. The frozen 26-id roster is `S0_FRESH..S8_CURRENT_OPERATION_PROCEEDS`
  (9) plus `F2_0_FRESH..F2_16_STALE_B_TERMINAL` (17), and it carries the S7
  abandoned-operation fence and the S8 positive control inside the compared set.
- `evidence/c13-w2-inherited-c7-f1-fresh-inittask-route.log` — the same route
  with the new C13-F1 leg: 55 tests, exit 0, the
  `OPD01C9C1C13_F1_FRESH_INITTASK` fence/positive-control observations, and the
  26-row roster still GREEN.
- `evidence/c13-w2-observer-strict-rosters-c11-route.log` and
  `evidence/c13-w2-observer-strict-rosters-c7-route.log` — the two observer
  strict rosters GREEN alongside the corrected 10/10/10/10 roster
  (`OPD01C9C1C13_ROSTER`, `OPD01C9C1C13_MISMATCHES=[]`).

### Honest limitations (not claimed)

- The C13 **observer** rows (four `C13_VCC03I`,
  `C13_F6_COMPLETED_MARKER_SURVIVED`,
  `C13_F1_FRESH_INITTASK_S7_FENCE_S8_POSITIVE_CONTROL`, plus the F1/F3/F4/F5/F6/P1
  rows) are **not yet bound into the final compiled roster**: the versioned
  oracle `verification/opd01c9c1c13.harness.dfy` emits only the ten corrected
  rows. That binding is Milestone-4 gate-side work
  (`gate/kernels.ts::OPD_TARGET` plus the incumbent `opd01c5`
  roster/source-admission route).
- Milestone 3 (fresh mandatory `dafny verify` **and** `dafny audit` of the final
  closure, compiled-artifact identity binding, M1–M4 and comparator corruption
  controls with exact-byte restore and GREEN rerun) is **not** delivered.
- Milestone 4 (canonical scoped native VTK receipt for
  `opd01-canonical-adversarial-gate`, affected bound-CQ exact-source renewal
  with the OPD native scope reported **UNBOUND**) is **not** delivered.
- The two host gates remain **deliberately unconsumed**.
- One self-inflicted defect inside `d260fc8ae` is recorded honestly: the C13-F1
  insertion first left an extra closing brace (`[PARSE_ERROR] Unexpected token`,
  the test file reported `1 failed | 10 passed`, exit 1); the stray brace was
  removed and the unmodified route re-run GREEN. The committed bytes are the
  repaired ones.

No fresh D1 credit is claimed by this addendum; the terminal disposition of this
continuation remains **D2 —
`OPD01_C9_C1_CONTINUATION13_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`**, root
**NOT** attested.

Exact reopen: bind the six C13 observer rows into the final compiled roster via
`gate/kernels.ts::OPD_TARGET` and the incumbent `opd01c5` route, then run the
fresh mandatory `dafny verify` **and** `dafny audit` of that final closure with
compiled-artifact and toolchain identity binding, the mutant/corruption controls
with exact-byte restore, the canonical scoped VTK receipt, the affected bound-CQ
renewal, and the two registered host gates last.


## Addendum 2 — M3 (mandatory fresh Dafny verify/audit + compiled oracle) and M4 (canonical scoped OPD gate + CQ inventory)

This addendum records the M3 and M4 increments that were delivered after Addendum 1.
All subjects are committed on `main`; `PRODUCTION_DELTA=NONE`; no VSIX, no push.

### M3 — fresh formal verification, audit, compiled correspondence, mutants

Executed in the pinned Dafny 4.11.0 / Z3 4.16.0 / Node v22.22.3 environment, on
fresh sources (not a cached artifact):

- `dafny verify` c10 = 22 verified / 0 errors; C13 harness = 9 verified / 0 errors.
- `dafny audit` — zero findings on both.
- `dafny build --target:js` + `node` emitted the 10 expected rows (artifact
  172818 B, sha256 `d250bd9758d6d33e7c4eb4cbdb8e71b77fb04e4a3c56ee105a57e8e122bc59c6`).
  Commits `9910a811`, `f022ea4a`.
- Mutant discipline: M1 killed (c5 41v/7e, c10 21v/1e), M2 killed (c6 40v/1e),
  M3 vacuity survivor (31v/0e), M4 not-invoked (c4 58/0, c10 22/0) — all on
  disposable `/tmp` scratch copies; survivor discharge documented
  (`evidence/c13-m3-m3-m4-survivor-discharge.md`, `db1f8c92`).
- Transitive include closure: 9 modules each individually verified and audited,
  green, problems `[]` (`verification/opd01c9c1c13.closure-receipt.ts`,
  `d6045c59`) — because `dafny verify <harness>` does not re-verify its includes.
- Inherited evidence cited, not re-invented: 25 canonical rejects (c3c3 10 +
  c5c5 12 + c8 3) and 24 prior self-authored kills
  (`evidence/c13-m3-inherited-canonical-mutant-evidence.md`, `523ddca4`).
- 14 comparator corruption controls; 2 genuine REDs (duplicate row, row-order)
  preserved, then fixed in qualification-only code and re-verified at the
  unfiltered 66/66 C11 route (also repairing an inherited P1 discriminator
  regression previously hidden by the `-t CONTINUATION-13` filter).

### M4 — canonical scoped OPD gate PASS (native scoped VTK receipt)

- `gate/kernels.ts::OPD_TARGET` extended with the c10 (22) and c13 (9) models and
  pinned SHAs (`c38d76ea`).
- First scoped run failed at `OPD_A02_SOURCE_ADMISSION` on pre-existing source
  drift → 56-subject drift table (OK 53, DRIFT 3, ABSENT 0); predecessor manifest
  archived byte-exact (`evidence/c13-m4-predecessor-opd01c5c5.correspondence.manifest.json`);
  3 hashes rebound to current bytes (`4e73c858` / TREE
  `44c889ae245abb18bc841297ce636eaacc161d8d`). Root cause proved by git: manifest
  last rebound at `e02c1a978` 05:22:07 while production files changed later at
  `aad22b6ae` 13:29:25 — the gate could not have passed on the C12/C13 entry
  subject (precedent: ACT-…-A02-DOGFOOD-SOURCE-DRIFT-RECOVERY-01).
- Canonical scoped target re-run with `OPD_RUN_OUT=/tmp/c13-m4/receipt-run`
  (explicit, invocation-owned destination; fail-closed when absent) and captured
  the genuine native receipt into `evidence/c13-m4-native-receipt/`:
  `OPD_QUALIFICATION_VERDICT=PASS`, `GATE_EXIT=0`; models c3c3 70 / c8 32 /
  c5c5 61 / c10 22 / c13 9 all audit-clean; 25/25 mutants rejected; 56 A02
  subjects admitted (manifest `ed11427becd55c2c…`); AFV `FRESH_AFTER_REBUILD`
  subject `4e73c8581720…`; external correspondence gate executed fresh, exit 0,
  receipt `6b67c17afeac7b0e`; correspondence receipt file sha256
  `6b67c17afeac7b0e5c4642bda5e0ceb4a3ba6f539d839a89055ca0868a864665` (27/27
  CORP rows PASS, 33/33 seam witnesses MATCHED, 21/21 C5C5 rows / 8/8 controls).
  Commit `10f470056129`.

### M4 — affected bound-CQ exact-source inventory (honest, incomplete renewal)

The incumbent read-only status route (`status/freshness-status.ts`, policy
`cq02c1-status-policy-v1`) reports 25 subjects on the current subject. **13**
cite the C13-modified `gate/kernels.ts` in their non-CURRENT reasons (six pure
`INPUT_CHANGED`; seven with additional pre-existing defects). **6** of those
thirteen are members of the frozen 11-subject mandatory cohort. The OPD native
subject `vtk-target.opd01-canonical-adversarial-gate` reports `NOT_QUALIFIED` /
`NO_FRESHNESS_BINDING` — `status/registrations.ts` deliberately keeps it
`binding: { kind: "none" }`, so it never yields CURRENT; reported **UNBOUND**
honestly. Selective renewal (`status/ci-qualification.ts --subject <id>`) returns
`TYPED_NON_SUCCESS` exit 3 (`CI_ENROLLED_SCOPE_NOT_ENROLLED`,
`SELECTION_STALE_CANDIDATE`, `PINNED_ENVIRONMENT_NOT_RESOLVED`) for both a
non-cohort and a cohort affected subject, so **no affected bound subject could be
renewed to CURRENT**. Full record:
`evidence/c13-m4-cq-inventory/AFFECTED-BOUND-CQ-INVENTORY.md`. Policy untouched,
cohort untouched, no CURRENT invented.

### Disposition (unchanged)

Terminal disposition remains **D2 —
`OPD01_C9_C1_CONTINUATION13_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED`**, root
**NOT** attested, no qualified handoff. Exact reopen now reduces to: renew the
affected bound-CQ subjects (at minimum the six frozen-cohort members) through an
admitting route on the final committed subject, then run the two registered host
gates last on that exact subject.

