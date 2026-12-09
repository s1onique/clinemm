# FELT-01 — Terminal Report

**ACT:** `ACT-CLINEMM-FACTORY-ECONOMICS-LEAN-PRODUCTION-TRIAL-01` (Alias FELT-01)

## Disposition: `CAPTURE_INSUFFICIENT`

**The ACT's primary question is not answered.** This is stated plainly rather
than dressed up as a null result: a null result would require both arms to have
run and both to have been measured. Arm A ran and was measured; **Arm B never
ran.** No arm produced an independently-verified accepted production repair, so
the primary endpoint — *cost per accepted outcome* — is **undefined, not zero**,
and **no comparative claim of any direction is admissible.**

---

## 1. What the mission asked, and what was actually established

**Mission.** Determine whether reducing Factory governance and using
production-boundary-first engineering lowers the cost of **accepted** production
repairs without degrading correctness.

**What was established.**

1. The **evaluation mechanism works** on a real arm. The existing FEM-01
   analyzer produced a fully conserved, independently-verifiable report over a
   real headless run (22/22 usage records, cost conserved, attempts conserved,
   usage completeness complete). The frozen oracle discriminated on a real arm
   delivery as well as on all four calibration fixtures. Arm isolation, the
   provider pin, and the per-arm credential separation all held.
2. The **environment blockers from the two prior pilots were re-tested, not
   assumed**. PILOT-01's provider-entitlement blocker is **CLEARED** (the
   pinned `minimax`/`MiniMax-M3` account answers, HTTP 200). PILOT-02's
   sandbox-containment blocker is **STILL LIVE** (`sandbox_apply: Operation not
   permitted`, exit 71) — an environment fact, disclosed as a limitation of
   side-effect containment and explicitly not as a limitation of the economic
   measurement.
3. A **new, previously uncharacterised blocking defect** was found and traced
   to source: in a non-TTY headless run the shell tool is not admitted on the
   first attempt, and the model's mistake budget is consumed before the
   command-policy path engages. Eleven admission routes were probed by
   execution.

**What was NOT established.** The paired comparison. Neither arm produced an
accepted repair; Arm B produced no data at all.

---

## 2. The measured result

Arm A, measured by the existing FEM-01 analyzer (unchanged):

| Endpoint | Arm A value |
|---|---|
| Provider cost (catalog-priced estimate) | **$0.09692208** (actual invoice **unavailable**, not zero) |
| Input / output / cache-read / reasoning tokens | 884,288 / 3,453 / 757,568 / 7,757 |
| **Logical requests / physical attempts** | **22 / 22** (reported separately) |
| Retry attempts | 0 |
| **Charged rounds** | **unavailable** (current-quantum-only counter; the ledger snapshot was missing) |
| Wall time (first→last attempt) | 136.5 s; inter-attempt gap above 60 s threshold: 0 ms |
| Operator interventions | 0 (operator / system / resume = 0 / 0 / 0) |
| **Time to first valid production-seam RED** | **unavailable** — no test was ever executed against the seam |
| Correction expenditure | $0 / 0 attempts (`recovery` slice empty) |
| Governance expenditure | $0 / 0 attempts (`governance` slice empty) |
| **Accepted outcome** | **`REJECTED`** — oracle R2 failed at exactly `5 failed \| 13 passed (18)`, the identical historical RED shape |
| Escaped defects | **0** — no tracked change under `sdk/` in the arm repo; the defect remains unrepaired |
| Evidence quality | **no valid RED, no GREEN.** The arm *reached* the seam (481 mentions of `evidence-continuity`, 475 of `compaction.ts`) and reached the correct diagnosis, but produced no executable witness and no repair |

**Arm B: no data.** Never executed.

**Input-side delta (measured, and explicitly not an economic result):** Arm B's
always-loaded surface is 65,220 B vs Arm A's 82,661 B — **−17,441 B (−21.1%)**,
with on-demand surfaces byte-identical between arms.

**Why no comparison is made.** Three independent facts each block a comparative
claim on their own: no accepted outcome in either arm (so the 25 % screening
threshold has no finite denominator); no production-seam RED in either arm (so
the ACT's most Lean-relevant endpoint is unavailable, not zero); and no Arm B
data at all. **A cheaper failure is not an economy** — Arm A's $0.0969 is the
cost of a *failure*, and substituting it for a cost-per-success figure would be
the substitution of a convenient number for a verified outcome.

---

## 3. Recommended decision (one) — the smallest justified recommendation

**Do not expand the experiment and do not change Factory governance yet.
First, make the headless shell admissible on the first attempt, then re-run the
already-frozen pair.**

This is the smallest recommendation the evidence supports, and it is
deliberately *not* "build a bigger experiment":

| Why not something bigger | Evidence |
|---|---|
| Not "adopt Factory Lean" | the treatment was never executed. No evidence about its economics exists. |
| Not "reject Factory Lean" | likewise. Arm A failing says nothing about Arm B. |
| Not "expand to more workload classes" | the ACT permits expansion only if the first pair establishes that the mechanism works. The mechanism is demonstrably **sound**, but it has not been shown to **complete a pair** — the blocker is an envelope property, not a property of the mechanism. Expanding now would multiply blocked runs. |
| Not "change the runtime" | the ACT forbids a new governor, grant mechanism or routing change. The defect is diagnosed; whether to fix it is a separate, operator-owned decision. |

**The single concrete change that would unblock the measurement.** The headless
CLI needs `run_commands` admitted on the *first* attempt in a non-TTY session.
The mechanism already exists and was proven to work (`--auto-approve true`
admitted the shell reliably in probes P2/P10/P11) but is reached only after 3–5
mistake-budget iterations, because
`apps/cli/src/runtime/command-policy-host.ts:593-601` sets
`run_commands: { autoApprove: false }` unconditionally while
`apps/cli/src/utils/approval.ts:72-77` rejects the first attempts for lack of a
TTY. Making the command-policy path the *first* route for shell tools in a
headless run — rather than the terminal-approval fallback — would remove the
defect without inventing any new governance mechanism.

**Cost of that step:** one bounded runtime fix, outside this ACT's scope, or an
operator-authorized headless admission route. Either is smaller than expanding
the experiment.

---

## 4. Delivered artifacts

| Artifact | Path | Identity |
|---|---|---|
| Environment probe (7 executed probes) | `.factory/evidence/…FELT-01/ENVIRONMENT-PROBE.txt` | 244 lines |
| Frozen paired experiment specification | `.factory/evidence/…FELT-01/EXPERIMENT-SPEC.md` | 516 lines, 15 sections, frozen before any arm ran |
| Independent acceptance oracle self-check | `.factory/evidence/…FELT-01/ORACLE-SELFCHECK.txt` | 199 lines, 4/4 fixtures discriminate |
| Pair execution record | `.factory/evidence/…FELT-01/PAIR-EXECUTION-RECORD.md` | 205 lines, 9 sections |
| Comparative analysis | `.factory/evidence/…FELT-01/COMPARATIVE-ANALYSIS.md` | 239 lines, 9 sections |
| Terminal report (this file) | `.factory/evidence/…FELT-01/TERMINAL-REPORT.md` | — |

Retained executions (outside the repo, per the isolation design):
`/tmp/felt01/retained/arm-a-attempt1-aborted/`,
`/tmp/felt01/retained/arm-a-attempt2-aborted/`, `/tmp/felt01/arm-a/`.

---

## 5. Constraints honoured and invariants conserved

| Constraint | Status |
|---|---|
| No new accounting subsystem | **Honoured** — FEM-01 analyzer reused unchanged; self-test 9 pass / 0 fail |
| No new runtime governor / grant mechanism / routing / memory | **Honoured** — none written |
| No stagnation-threshold change | **Honoured** |
| No VSIX packaging / GUI dogfood | **Honoured** — none performed |
| No speculative production policy activation | **Honoured** |
| No production change in the main repository | **Honoured** — the only tracked delta is this ACT's evidence directory; oracle R7 verified clean |
| Prior FEM evidence preserved | **Honoured** — `ACT-CLINEMM-FACTORY-ECONOMICS-01`, `-CORRECTION-01`, `-03-PILOT-01`, `-03-PILOT-02` untouched |
| Prior historical evidence preserved | **Honoured** — `ACT-CLINEMM-COMPACTION-EVIDENCE-CONTINUITY-*` untouched |
| No weakening of acceptance criteria | **Honoured** — the frozen oracle is **stricter** than the historical scenario and identical for both arms |
| Independent acceptance; evaluator must not accept weaker evidence because an arm uses Factory Lean | **Honoured** — same oracle, same frozen suite, same seven checks for both arms; the trivial-stub fixture proves surface markers do not pass |
| Failed and halted executions retained | **Honoured** — all three Arm A attempts retained with logs, exit codes and timestamps |
| Treatment not evaluated on its economics | **Honoured** — Arm B's execution was deliberately not run after Arm A aborted, because a second blocked arm would have cost real money without changing the disposition |

**Correctness invariant conservation.** The treatment contract preserves all
incumbent runtime safety, operator authority, sandbox, repository trust,
execution ownership, resource containment and verification protections. Nothing
in this ACT weakened them. The evaluator-controlled frozen suite was not
modified by any arm.

**Two recorded discrepancies, not glossed:**
1. The frozen suite's **committed** sha256 is `b7f65b20…`, not the `dfa7e05f…`
   recorded in PILOT-02's prose (which described a pre-closure draft). The
   committed artifact was verified discriminating by execution; both
   authoritative digests are recorded in `ORACLE-SELFCHECK.txt`.
2. The main repository HEAD at execution was `7ea8b441…`, not the `90ecf69c…`
   recorded in the frozen spec (PILOT-02's freeze identity). The evaluated
   source derives from the historical pre-fix commit and is unaffected.

---

## 6. Scope discipline (frozen, honoured)

- **Initial scope:** exactly one representative multi-component production
  repair — the compaction evidence-continuity defect (production seam
  `sdk/packages/core/src/extensions/context/compaction.ts` + `task-contract.ts`
  + a carry-forward module), with its existing executable RED witness
  `5 failed | 13 passed (18)`.
- **Expansion to other workload classes: NOT performed.** The ACT permits it
  only if the first pair establishes that the mechanism works. It does not.
- No successor implementation project is initiated here. This ACT delivered a
  frozen specification, a proven oracle, a measured single-arm baseline, a
  precise diagnosis of the blocking defect, and one recommendation.

---

## 7. Reproduction

```bash
# the existing analyzer, unchanged, over a measured arm
bun factory/scripts/economics/factory-economics.ts \
    --cline-data /tmp/felt01/arm-a/cline-home/data --sessions 12 \
    --out /tmp/felt01/arm-a-baseline.json

# the independent oracle against an arm delivery (exit 0 = ACCEPTED, 1 = REJECTED)
CLINE_MAIN_REPO=/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth \
bun .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/oracle/accept.ts \
    --repo /tmp/felt01/arm-a --workspace /tmp/felt01/arm-a

# the oracle's own four-fixture self-check
bun .factory/evidence/ACT-CLINEMM-FACTORY-ECONOMICS-03-PILOT-02/oracle/accept.ts \
    --repo /tmp/fem03-pilot02/fixtures/green-repo --workspace /tmp/fem03-pilot02/fixtures
```

**Terminal disposition:** `CAPTURE_INSUFFICIENT`.
