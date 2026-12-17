# ACT-CLINEMM-VTK-TOCA-01 — Terminal Report

ACT_ID: ACT-CLINEMM-VTK-TOCA-01 — Terminal Authority Formal Composition Qualification
Initiative: VTK. Cross-cutting parent: EAC / TOCA. Date: 2026-12-17.

## Source identity

- ENTRY_HEAD: `392fb03cbdc0c1cfc0641ba484e5e931401f0cf8`
- ENTRY_TREE: `e96671df6cbae68c7fb131f8773d440499fc1e42`
- Reported historical C5-C2 subject `448ee6f2` is NOT an ancestor of ENTRY_HEAD; both descend from
  `4358585fe`; the four predecessor witness files are byte-identical between `448ee6f2` and the
  entry HEAD; intervening source delta is VTK-BWA-02 only (no terminal-authority seam change).
- Protected stashes preserved, untouched: `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (stash@{0}),
  `7e501263a5a52a1793458e4d273ab29f9622461d` (stash@{1}).
- QUALIFICATION_SUBJECT_HEAD: the commit that adds this evidence root's formal artefacts and docs
  (see manifest / git log); evidence-only receipts added after.

## Formal model identity and toolchain

- Model: `tools/formal-verification/verification/vtk_toca.terminal-authority.dfy`
  SHA-256 `70f86bca326f212bf459bc1064e1a053df549bc1fc075218c03336e7b1ae5335`.
- Harness: `tools/formal-verification/verification/vtk_toca.execution-harness.dfy`.
- Gate: `tools/formal-verification/verification/vtk_toca.formal-verify.ts` (+
  `vtk_toca.evidence-out.ts`).
- Toolchain: Dafny `4.11.0.0` (`/run/current-system/sw/bin/dafny`); Bun runtime for the gate.
- Verification: `dafny verify` -> **52 verified, 0 errors**; `dafny audit` -> 0 findings;
  no-bypass static scan CLEAN; harness 23 rows EXACT; comparator negative control DETECTED;
  distinct rows 23. Receipt: `formal-verify-receipt.txt` (VTK_TOCA_FORMAL_VERIFY=PASS).

## Production runtime delta

- ZERO production source / test / config delta. New files are development-only formal-verification
  tooling and evidence under `.factory/evidence/ACT-CLINEMM-VTK-TOCA-01/`.

## Theorem-by-theorem results (FORMAL_MODEL_VERIFIED, declared scope)

| ID | Theorem | Result |
| --- | --- | --- |
| T01 | Stale predecessor cannot mutate successor authority | proved (frame lemmas + admission advances gen; composed successor conservation) |
| T02 | Unchanged episode cannot grant unbounded recovery entitlement | proved (episode changes only on contraction; per-episode allowance 2; absolute ceiling 4) |
| T03 | Intervention publication idempotent per canonical identity | proved (`publishes == |publishedKeys|`, duplicate inert) |
| T04 | Settlement cannot release an unrelated obligation | proved (held ⊆ prev; unrelated held conserved; foreign/mismatched refused) |
| T05 | Missing/unretained evidence cannot fabricate observation | proved (unretained/refused/no-receipt frame; snapshot defers) |
| T06 | Protected reservations survive pressure | proved (pressure evicts only unprotected; authorized release only) |
| T07 | Containment reconcile does not settle observation debt | proved (held/observed/settlements unchanged; verdict discriminates owner/pgid) |
| T08 | Valid progress grants fresh entitlement | proved + reachable (`epoch+1`, `episodeConsumed=0`, `totalConsumed` conserved) |
| T09 | Completion authorization requires empty authoritative hold set | proved (authorize and commit independently guarded) |
| T10 | Duplicate/reordered admissible events preserve invariants | proved by induction over arbitrary finite histories (`T10_AllHistoriesSafe`) |

Plus frame conditions (`Frame_*`) and six reachability/non-vacuity lemmas (`Reach_*`).

## Correspondence scope (honest)

- Predecessor production-seam witnesses replayed fresh on this subject: 4 files, **38/38 green**
  (`receipt-toca-predecessor-witnesses-vitest.log`, exit 0). Evidence class: REAL_PRODUCTION_SEAM
  (scripted transport — not live).
- No new TOCA-specific correspondence test, mutants (M01–M13) or canonical VTK gate registration
  (Q09/Q10) were produced in this increment.

## Gate summary (Q01–Q15)

- Q01 PASS: identity/seam reconciliation (recon.md).
- Q02 PASS: pinned toolchain + model identity, 0 errors/timeouts.
- Q03 PASS: T01–T10 + init/induction/frame roster verified.
- Q04 PASS: assumptions.md written.
- Q05 PASS: reachability/non-vacuity harness exact equality.
- Q06 PARTIAL: predecessor production-seam replay 38/38 on current subject; no new composed C01–C12 harness.
- Q07 PARTIAL: C13 NOT_APPLICABLE_NO_REPAIR (no production repair); C14 predecessor replay done; typecheck carried by Q11.
- Q08 NOT_EXECUTED: M01–M13 mutants not authored in this increment.
- Q09 NOT_EXECUTED: TOCA target not registered in canonical VTK gate.
- Q10 NOT_EXECUTED: unscoped canonical gate not extended for TOCA.
- Q11: extension typecheck (receipt `receipt-toca-typecheck.log`).
- Q12: repository hygiene (receipt `receipt-toca-hygiene.log`).
- Q13 NOT_EXECUTED: full applicable regression suite / VTK gate suite not re-run in this increment.
- Q14: evidence hashes + production-delta audit (`SHA-256SUMS`).
- Q15: this report.

## Terminal disposition

**D2 VTK_TOCA_FORMAL_CORE_QUALIFIED_CORRESPONDENCE_PARTIAL.**

Rationale: the formal transition system is verified, non-vacuous, assumption-registered and
machine-checked (52 verified, 0 errors, harness exact), and the predecessor production-seam
witnesses replay green on the current subject; but mandatory TOCA-specific correspondence through
the production seams (C01–C12 harness), the adversarial mutation campaign (M01–M13), and canonical
VTK gate registration (Q09/Q10) are incomplete in this increment. No end-to-end qualification is
claimed. No production defect (D3) was established.

## Exact reopen condition

- Author a TOCA-specific production-seam correspondence harness covering C01–C12 and record
  per-scenario counts.
- Author and execute M01–M13 negative controls (model-level formal mutants + production seam
  discriminators) against the same properties.
- Register the TOCA target in `tools/formal-verification/gate/kernels.ts` (`RidTargetSpec`/target
  registry) and dispatch it from `vtk-qualify.ts` for both scoped and unscoped canonical gates,
  with adversarial controls; re-run Q09–Q10 and the full regression/VTK gate suite (Q13).
- Freeze a new exact subject, re-run all mandatory gates freshly, regenerate SHA-256SUMS.
