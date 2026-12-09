# VA-01 — W5 VERIFICATION AMPLIFICATION RESULT

## W5 exit marker: **NO_ADDITIONAL_AMPLIFICATION_REQUIRED**

## §11.1 SURVIVING-MUTANT WORKFLOW — not entered, because there are no survivors

The §11.1 workflow (GREEN → RED → GREEN) applies to **each meaningful surviving
mutant**. The baseline mutation challenge in W4 established that the incumbent suite
kills **12 of 12** frozen meaningful mutants — there are **zero survivors**, so the
workflow has no member and no test-strengthening witness was required.

**No artificial deficiency was created to justify the ACT.** §10.4 is explicit: *"If
all meaningful mutants are already killed, this is a valid finding. Do not create
artificial deficiencies to justify the ACT."*

## §11.2 MINIMIZE TEST COUNT — what was actually added, and why

The W3 independence witnesses were already written (22 tests in one file) before the
mutation challenge was run, because W3 (§9) requires executed independence witnesses
and the frozen decision inventory from W2. They were **not** written as
mutation-response code: no test in that file references a mutant, a mutant ID, or a
mutation-specific expectation. Every witness asserts a contract-derived outcome.

The count was minimized as §11.2 requires:

- **one** new file, not a new framework;
- **shared fixtures** (`committed(...)`, `eligibleItem(...)`) rather than per-case
  setup;
- **table-driven** loops for the registry-shaped decisions (D2, D3) instead of one
  test per tool name;
- **no bespoke framework** per mutation class;
- **no test** asserts that test-owned constants equal themselves.

| Metric | Baseline | Amplified | Delta |
|---|---:|---:|---:|
| Focused test count (W3 witness file) | 0 | 22 | +22 |
| Focused test count (incumbent suites A+B) | 18 | 18 | 0 |
| Test source LOC (new witness file) | 0 | 526 | +526 |

## §11.3 REAL PRODUCTION DEFECT DISCOVERY — none found

Every one of the 22 W3 witnesses passes against **unmodified** production source
(executed: 22 passed / 0 failed). No independently justified invariant test fails
against unmodified production code, so there is:

- no incorrect test expectation,
- no incorrect fixture,
- **no genuine production defect**,
- no insufficient evidence.

**No `HALT_PRODUCTION_DEFECT_DISCOVERED`.** No production code was repaired or
touched at any point in this ACT.

## §12.1 AMPLIFIED MUTATION EVIDENCE — the COMPLETE frozen inventory re-executed

§12 requires re-executing the **complete** frozen inventory against the amplified
suite, not only the previously surviving mutants. The entire inventory was re-run.

**Amplified suite set:**

```
src/sdk/__tests__/task-work-ledger.work-plane-admission01.test.ts
src/sdk/__tests__/post-attestation-completion-liveness01.pacl01.test.ts
src/sdk/__tests__/task-work-ledger.verification-amplification01.va01-mcdc-witness.test.ts
```

| Mutant | Baseline | Amplified | Detecting witness | Disposition |
|---|---|---|---|---|
| M01 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `work-plane-admission01` + `pacl01` | killed by BOTH |
| M02 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` | killed by BOTH |
| M03 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `work-plane-admission01` | killed by BOTH |
| M04 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M05 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M06 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` (*"an UNESTABLISHED suspension fact is UNKNOWN, never 'not suspended'"*) | killed by BOTH |
| M07 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M08 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` + `work-plane-admission01` | killed by BOTH |
| M09 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` (*"the ROOT is eligible work only when it is STANDALONE, and a decomposed root is a container"*) **and** VA-01 witness `D6.C4/D6.C5/D6.C6` | killed by BOTH |
| M10 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` | killed by BOTH |
| M11 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` | killed by BOTH |
| M12 | KILLED_BY_ASSERTION | **KILLED_BY_ASSERTION** | incumbent `pacl01` | killed by BOTH |

**Final totals:** 12 frozen mutants; **12 KILLED_BY_ASSERTION**; **0 SURVIVED**;
0 PROVEN_EQUIVALENT; 0 INVALID_MUTANT; 0 COMPILE_REJECTED; 0 INFRASTRUCTURE_ERROR;
0 NOT_EXECUTED.

### Explicit disposition categories (§12.1)

| Category | Count | Mutants |
|---|---:|---|
| **Newly killed mutants** (baseline SURVIVED → amplified KILLED) | **0** | — |
| **Mutants killed by both suites** | **12** | M01–M12 |
| **Remaining survivors** | **0** | — |
| **Proven equivalent mutants** | **0** | — |
| **Invalid or compile-rejected mutants** | **0** | — |
| **Unresolved execution failures** | **0** | — |
| **Mutants not executed** | **0** | — |

**There is no remaining feasible, non-equivalent, safety-relevant survivor.** All 12
mutants are safety-relevant, and all 12 are killed. The qualification failure that
§12.1 names as a blocker does not arise.

### §13.4 VERIFICATION AMPLIFICATION — the identity-set calculation

`newly_killed` is computed from **mutant identity sets**, not aggregate subtraction:

- baseline kill set = `{M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12}` (12)
- amplified kill set = `{M01, M02, M03, M04, M05, M06, M07, M08, M09, M10, M11, M12}` (12)
- `newly_killed = amplified_kills \ baseline_kills = ∅` → **newly_killed_count = 0**

The VA-01 witness file independently detects at least one mutant that the incumbent
suite ALSO detects (M09 is killed by both the incumbent PACL-01 test and the VA-01
`D6.C4/D6.C5/D6.C6` witness). It therefore adds **redundant** detection on this
inventory rather than **new** detection — which is exactly why the amplified suite
produces no newly-killed mutants.

### A CONTRADICTION THAT WAS RESOLVED (not glossed over)

During the amplified pass, M09 was observed with two different verdicts in two runs
(KILLED in one, SURVIVED in the other). The cause was identified from the run logs:
the SURVIVED observation came from a run in which the **previous** mutant's
mutation was still applied to the production file (the harness's pinned-hash gate
fired and restored the file from git before that run), so the source under test was
not the intended single-mutant source. The M09 **baseline** log shows the truth:
the incumbent PACL-01 test *"the ROOT is eligible work only when it is STANDALONE,
and a decomposed root is a container"* FAILS against M09, and the VA-01 witness
`D6.C4/D6.C5/D6.C6` FAILS against it too. M09 is killed by both suites.

The verdict reported in the matrix above is the one from the **corrected,
single-mutant, pristine-source** run. No mutant was counted as a survivor on the
strength of a run against a wrong source.

## §12.2 SOURCE CONSERVATION

| Check | Result |
|---|---|
| Production source SHA-256 after the full challenge | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| Pinned pristine SHA-256 at ENTRY_HEAD | `f7d879d39593b2528df60c5919dd6b40cc7f9d3a03037c10b6032d103233200b` |
| `git diff HEAD -- apps/vscode/src/sdk/task-work-ledger/before-tool-admission.ts` | **empty** |
| `git status --short` (production paths) | **clean** — only untracked VA-01 additions |
| ACTIVE_TEMPORARY_MUTANTS | **0** |

**PRODUCTION_SEMANTIC_DELTA = ZERO**
**PRODUCTION_SOURCE_DELTA = ZERO**
