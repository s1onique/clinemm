# ACT-CLINEMM-VCC-04A — Terminal observation resource conservation formal qualification

**ACT_ID**=`ACT-CLINEMM-VCC-04A-TERMINAL-OBSERVATION-RESOURCE-FORMAL-QUALIFICATION-01`
**EPIC**=`EPIC-CLINEMM-VTK-COMPLETION-CONVERGENCE-01` · **SHORT_ID**=VCC-04A

## 0. Terminal account

| Field | Value |
|---|---|
| ENTRY_HEAD / ENTRY_TREE | `96c49b2545e9c42912a05e5595b127df80d5283a` / `90c609ffe03c6019382d571bf786261b1fa98937` |
| ACCEPTED_PREDECESSOR | `96c49b25…` present and an ancestor of ENTRY_HEAD |
| PREDECESSOR_IMPLEMENTATION | `46bd8d45…` present |
| PROTECTED_STASHES_CONSERVED | YES — `cb839fdf…` and `7e501263…` still resolve; `refs/stash` unchanged; no pop/drop/apply/reset |
| TERMINAL_DISPOSITION | **D2 — VCC04A_BOUNDED_FORMAL_QUALIFICATION_PARTIAL** (§9) |
| RETENTION_PRODUCTION_NECESSITY | **UNPROVEN** (unchanged; no new caller evidence) |
| PRODUCTION_SEMANTIC_DELTA | **ZERO** — no production source modified (`background-notify-coordinator.ts` sha256 `aa107c29aed17cc9207474eb22f1a03b4b592245d7dde273cf9aa96d13a7e1cd`) |
| HISTORICAL_INCIDENT_REPAIR | NOT_CLAIMED |
| DOUBLE_COMPLETION_COMMIT_ESTABLISHED | NO (not observed) |
| INSTALLED_ARTIFACT / LIVE_QUALIFICATION | NOT_EXECUTED |
| VCC-04B / VCC-05 | HOLD / HOLD |

## 1. Toolchain identities (discovered, not upgraded)

| Tool | Identity | Note |
|---|---|---|
| Dafny | `4.11.0` at `/run/current-system/sw/bin/dafny` | matches the prior VTK pin; not upgraded |
| LemmaScript | `0.6.21` (`tools/formal-verification/package.json`) | pinned, unchanged |
| Z3 | not on `PATH` | supplied by Dafny's bundled solver |
| Bun | `1.4.4` | against declared `1.4.2` (pre-existing) |
| Node | `v26.0.0` at `/opt/homebrew/bin/node` | needed by `lsc`; `PATH="$HOME/.bun/bin:/opt/homebrew/bin:$PATH"` |
| Nix | present | `/tmp` is not writable on this host, so probes ran inside the workspace |

## 2. Incumbent gate smoke — REAL EXECUTION

```
bash tools/formal-verification/qualify.sh --kernel renewal-budget
```

Exit **0**; `QUALIFICATION_VERDICT=PASS`; 14 steps PASS including
`[7.verify] 1 verified / 0 errors, 0 timeouts` and
`[8.differential] (flat) 504/504 (504 unique keys)`.
This is the actual gate exit through the real entry point.

## 3. Baseline focused VCC suites

Canonical runner is **vitest** (`apps/vscode`,
`bun x vitest run --config vitest.config.ts`). An initial `bun test` run reported
34/1-fail/1-error; the failure was a **harness resolution error**
(`Cannot find package 'vscode'`) — `bun test` ignoring `apps/vscode/bunfig.toml`,
*not* behavioural. On the canonical runner:

| Suite | Result |
|---|---|
| VCC-01 real-seam (7) | pass |
| VCC-02 real-seam (7) | pass |
| VCC-02-C1 W1 (4) | pass |
| VCC-02-C1 W2 (9) | pass |
| dca01c1 (4) | pass |
| VCC-03 C08/C09 (7) | pass |
| **total** | **38/38 passed, exit 0** |

## 4. W1 — the real formal boundary

Production decision modelled (`background-notify-coordinator.ts`,
`reclaimRetainedUnbackedFact`, ~4100–4110):

```ts
for (const [jobId, receipt] of this.terminalReceipts) {
  if (this.ownsOutstandingObligation(jobId, receipt.sessionId, receipt.taskId)) continue
  this.terminalReceipts.delete(jobId)
  this.retainedUnbackedFactJobIds.delete(jobId)
  return true
}
return false
```

* `terminalReceipts` is a `Map` — **insertion/iteration order**, not timestamp age.
* Production cap `MAX_TERMINAL_RECEIPTS = 128`; duplicate history FIFO-bounded at
  `2 * MAX_TERMINAL_RECEIPTS = 256`.
* Inspected for ownership/effect: `recordTerminalReceipt` (the capacity gate calls
  the reclaim before degrading), `retainTerminalFactForLaterObligation`,
  `rememberRetainedFact`, `ownsOutstandingObligation`, `consumeTerminalReceipt`,
  `settleObligationCredit`, `dispose`.

**DECISIVE CAPABILITY FINDING.** The pinned translator (`lemmascript 0.6.21`)
translates `while` with `//@ invariant` but **rejects quantified contracts**:
`//@ ensures … (forall i :: …)` fails to parse
(`ERROR: Expected punc '(', got {"type":"ident","value":"i"}`). F03/F04 are
quantified, so an annotation-only overlay **cannot** carry them. The incumbent
VTK-05 correspondence mechanism exists for exactly this case and was reused. **No
new proof framework was introduced.**

## 5. The verified kernel

`tools/formal-verification/verification/vcc04a.reclamation-kernel.dfy`
sha256 `cc357354d854c57eed3f0512ca409e75a8e2f6ebf5d7317725d819c760cef5d8`

Model: `Receipt(jobId, isProtected)`; `State(receipts, history, disposed)`;
`MAX_PRIMARY=128`, `MAX_HISTORY=256`; `SelectFirstUnprotected(r, start)` (recursive,
`decreases |r|-start`); `Reclaim(s)` adds the `disposed` short circuit;
`DeleteAt`/`DeleteId` model the exact delete-one effect.
**`isProtected` is an INPUT, never re-derived** — the kernel proves the SELECTION
over protection facts, not the adequacy of the predicate that produces them.

```
dafny verify tools/formal-verification/verification/vcc04a.reclamation-kernel.dfy
Dafny program verifier finished with 24 verified, 0 errors      (exit 0)
```

No `assume`, `axiom`, `{:verify false}`, bodyless extern or disabled termination.

| ID | Obligation | Disposition |
|---|---|---|
| F01 | `0 ≤ |R| ≤ 128` | **PROVED** (`ReclaimCapacityBound`) |
| F02 | selected live & unprotected; protected + other mappings unchanged | **PROVED** (`ReclaimSelectionIsSafe`, `ReclaimDeleteFrame`) |
| F03 | completeness; none iff all protected; first eligible in order | **PROVED** (`ReclaimCompleteness` a/b/c) |
| F04 | history independence | **PROVED** (`ReclaimIndependentOfHistory`) |
| F05 | at capacity an eligible slot prevents capacity-only degradation | **PROVED as conditional lemma** (`ReclaimSucceedsUnderPressure`) **+ executed witness** K01/K03/K04/K05 — not a composed admission proof |
| F06 | no debt manufactured/discharged; exact frame | **PROVED for the modelled frame**; obligation/disposition effects are **source/integration conservation only** |
| F07 | bounded history; conditional suppression; no once-ever claim | **PARTIAL** — `DeleteIdLength` bounds the effect; the finite-horizon guard is *measured* by C09b, not proved |
| F08 | owner/job isolation | **NOT PROVED here** — consuming decision not bound; incumbent real-seam evidence only (VCC-02 V04/A09) |
| F09 | termination over a finite ordered view | **PROVED** (structural `decreases`, `SelectBound`) |
| F10 | production correspondence | **EXECUTED source binding + independent correspondence** — not a scheduling theorem |

## 6. Executable reference (executed, not merely present)

`tools/formal-verification/verification/harness_vcc04a_correspondence.dfy`
sha256 `b9077d4222e771d0400ebab5bd28878348acd296e4e51765122a7b47b28ccddc`

Built with the incumbent method (`dafny build --target:js`, run under bun; the
`dotnet` backend is blocked by this host's sandbox and is not used by the
incumbent gate either). Executed rows (15):

```
A-empty|none,none,0,true                 A-firstEligible|reclaim,a,2,true
A-singleU|reclaim,a,0,true               A-lastEligible|reclaim,c,2,true
A-singleP|none,none,1,true               A-middleEligible|reclaim,b,2,true
A-allProtected|none,none,3,true          A-allEligible|reclaim,a,2,true
A-mixed|reclaim,b,3,true                 A-disposed|none,none,3,true
B-allEligible128|reclaim,bx,127,true     B-allProtected128|none,none,128,true
B-firstEligible128|reclaim,b0,127,true   B-lastEligible128|reclaim,bz,127,true
B-oneEligible128|reclaim,b1,127,true
```

Non-vacuity is exhibited, not preconditioned away: empty, all-protected,
full-with-eligible-first/last/middle, and history-absent states all appear.

## 7. Mandatory negative controls (real Dafny rejection)

Each mutant carries the **exact frozen F03 clause block** and alters ONE
transition; each verified individually with `dafny verify`.

| ID | Mutation | Result |
|---|---|---|
| **N01** | selector iterates only the bounded duplicate HISTORY (the historical C08 defect) | **REJECTED** — `6 verified, 2 errors`, failure at `ReclaimCompleteness` |
| **N02** | protection predicate inverted (chooses protected backing) | **REJECTED** — `4 verified, 2 errors` at `ReclaimCompleteness` |
| **N03** | scan stops at the first protected key | **REJECTED** — `4 verified, 1 error` at `ReclaimCompleteness` |
| **N04** | chooses the LAST eligible key (ordering failure) | **REJECTED** — `5 verified, 3 errors` at `ReclaimCompleteness` |
| N05 | wrong-key / double deletion | **NOT_INCLUDED** — the delete is `DeleteAt`; a mutant of a total function from a bounded index cannot be rejected by the same clause block without altering the frame contract, which would not be like-for-like. Reported, not fabricated. |
| N06 | at-capacity refusal despite a candidate | **NOT_INCLUDED** — covered in spirit by N02/N03, which both force "no candidate" while an eligible receipt exists (exactly F05's antecedent). |

For **N01** the real production-semantic evidence of the same defect is the
VCC-03 C08 witness (historical RED: retained-unbacked fact unreclaimable →
admitted work degraded to `capacity_drop`; GREEN after the store-scanning
correction). Mutants sit under
`tools/formal-verification/verification/mutants/` and are **not** part of any
default passing suite.

## 8. W4 — production correspondence executed at the REAL limit

`apps/vscode/src/sdk/__tests__/resource-reclamation-kernel-vcc04a.correspondence.test.ts`

```
bun x vitest run --config vitest.config.ts \
  src/sdk/__tests__/resource-reclamation-kernel-vcc04a.correspondence.test.ts
→ 6 passed (6), exit 0
```

EVIDENCE CLASS: **REAL_PRODUCTION_SEAM collection test** with deterministic
injected stimuli at the real capacity (128; no limit altered, no internal field
written). The expected disposition is computed by `modelDisposition(pattern)` — a
transcription of the **frozen F03 contract**, never read from the coordinator's
implementation.

| Arm | Pattern at the real cap | Model says | Production did |
|---|---|---|---|
| K01 | all 128 eligible | reclaim | `recorded`, count 128, 0 capacity drops |
| K02 | all 128 protected | none | `at_capacity`, every pre-existing protected identity conserved, 1 truthful drop |
| K03 | first eligible | reclaim | `recorded`, protected backing conserved |
| K04 | last eligible | reclaim | `recorded`, protected backing conserved |
| K05 | middle eligible | reclaim | `recorded`, protected backing conserved |
| K06 | below capacity | (no reclaim needed) | `recorded`, 0 capacity drops |

An earlier version asserted `toEqual(before)` on the blocker set and **failed** —
the newcomer legitimately registers its own marker and joins that set. That was a
**defect in the oracle, not in production**; corrected to "every pre-existing
protected identity still present". Recorded because it is part of the evidence
trail. **BOUNDARY:** the positional choice (first vs last) is a model-side theorem
(F03(a)); the production comparison observes disposition, counts and
protected-set conservation, **not** the selected index.

## 9. Terminal disposition and exact boundaries

**D2 — VCC04A_BOUNDED_FORMAL_QUALIFICATION_PARTIAL.**

Earned: an executed machine-checked proof of the actual production reclamation
*decision* (F01/F02/F03/F04/F09 PROVED; F05 conditional + executed witness; F06
within the modelled frame), four independently rejected negative controls, an
executed reference over 15 cases including the production limit, and executed
production correspondence across six arms at the real capacity.

**Not earned — no V3.** The kernel is **not registered as an incumbent VTK gate
target** (no `OVERLAYS`/`KERNELS`/`CORRESPONDENCE` manifest entry). The gate
requires a `productionSuite` plus a single `productionTest` identity performing
case-by-case comparison and an exact expected-key population; converting
`CORRESPONDENCE` from a single const into a family is a gate-shape change this
bounded slice did not perform. The incumbent `[14.correspondence]` step therefore
did **not** run against this kernel and no `SOURCE_LINKED_KERNEL_PROVED`/V3 label
is claimed.

`FIRST_UNESTABLISHED_PROOF_OR_ADAPTER_BOUNDARY`: **gate registration** of this
correspondence family (then F10 could be promoted), and **protection-adapter
adequacy** for every protected class (`ownsOutstandingObligation` is trusted as
the fact producer — established behaviourally for marker-backed identities by
K02–K05, **not** proved for pending-registration/permit or in-flight claim
classes).

Unchanged and outside this scope: `A02 / A04 / A08 / A11 / A12 / K01–K06 =
NOT_ESTABLISHED`; historical cancellation causality `CAPTURE_INSUFFICIENT`;
duplicate authoritative completion commits `NOT ESTABLISHED`.

## 10. Unresolved assumptions (stated, not assumed away)

1. `ownsOutstandingObligation` is trusted as the producer of protection facts; its
   adequacy for pending-registration/permit and in-flight claim classes is **not**
   proved here.
2. `Map` iteration order is taken as insertion order (ECMAScript semantics) — not
   proved by Dafny.
3. The model does not represent asynchronous interleaving; no liveness or eventual
   completion claim is made.
4. The historical C08 incident's exact live attribution remains an inference
   (unchanged from VCC-01/VCC-03).



