# ALM-02-C1 W4 — semantic mutants M01–M08 on the versioned C1 contract (v2)

Target: `tools/formal-verification/verification/alm02c1.global-learn-activation.dfy`
(sha256 `e348236a9631ab2acaa692b08199f9689f67facdd51d96ba057db1fd03e83354`,
the P0-E applicability-encoded successor; the v1 campaign on `d9541943…21a1`
is superseded — its M05 premise `digest != 0` no longer expresses
applicability, so the whole campaign was renewed on the new bytes).

Method: each mutant is a ONE-LINE semantic mutation applied to an ISOLATED copy
under `/tmp/alm02c1-mut/M0x/` by the recorded campaign script
`w4/run-mutants-v2.sh` (copied together with the unchanged include chain
`alm01c1.learn-admission.dfy`, `alm01c2.receiving-consent.dfy`,
`alm02.global-learn-lifecycle.dfy` and the C1 harness). Repository bytes were
never mutated; the pristine original digest was re-read after the campaign and
is unchanged (`e348236a…3354`). Tool: Dafny 4.11.0
(`/run/current-system/sw/bin/dafny verify <mutant>`).

| Mutant | One-line mutation (isolated copy) | Intended violated invariant | Observed result (real verifier failures, exit 4) |
| --- | --- | --- | --- |
| M01 | `Visible(d) := d.pending` (pending enable effective) | L1: pending/failed ON never live | 36 verified, **2 errors** — `L1_PendingOnNotLive` postcondition L154/L159; `L2_AckOnlyAfterCommit` postcondition L166/L169 |
| M02 | `Stage(d,next) := Durable(next,next)` (ack before durable write) | L2: ON ack only after durable commit | 36 verified, **2 errors** — L1 L154/L159; `L2_AckOnlyAfterCommit` L168/L169 (`FailWrite(Stage(...))` still enabled) |
| M03 | `Disable` `restored := s.override` (failed OFF retains effective grant) | L3: OFF revokes effective Learn immediately | 36 verified, **2 errors** — `L3_DisableRevokesNow` L178/L182; `L6_DisableRestoresOrdinary` L283/L285 |
| M04 | `Complete(s) := s` (obsolete completion does not invalidate) | L7/L4: stale token after completion rejected; obsolete binding never resurrects | 35 verified, **2 errors** — `L6_SecondTaskAdmittedWithoutReEnable` L292/L294; `L7_StaleTokenRejectedAfterCompletion` L322/L323 |
| M05 | `Promote` drops `&& applicable` from the promotion premise (non-applicable route with a digest inherits ALL — the EXACT P0-E production defect) | L5: non-applicable/unsupported route promotes nothing | 37 verified, **1 error** — `L5_NonApplicableRoutePromotesNothing` L236/L241 |
| M06 | `AdmitC1` applicability guard `s.hasBinding && s.bindingDigest == capDigest` → `true &&` (bypass current route/envelope resolution) | L8: capability drift rejected | 37 verified, **1 error** — `L8_CapabilityMismatchRejected` L349/L350 |
| M07 | `AdmitC1` ownership guard `s.sessionId == owner && s.liveSession == owner` → `true &&` (foreign owner accepted after await) | L7: foreign and replaced owners rejected | 36 verified, **2 errors** — `L7_ForeignOwnerRejected` L309/L310; `L7_ReplacedOwnerIsolated` L316/L319 |
| M08 | `AdmitC1` shadow/enforcement guard `Selector(f) == LearnAdmitted` → `true` | L8: hard floor, DENY and unsupported route never admitted | 35 verified, **3 errors** — `L8_HardFloorNeverPromoted` L332/L333; `L8_DenyNeverPromoted` L337/L338; `L8_UnsupportedRouteNeverAdmitted` L342/L345 |

Note on M06 (honest record): a first adaptation replaced only `s.hasBinding &&`
(keeping `s.bindingDigest == capDigest`) and SURVIVED (38 verified, 0 errors) —
it was a weaker mutation than the recorded M06. It was corrected to the
recorded two-line removal and then failed at the intended obligation.

Non-vacuity control (per mutant): every mutant still parses and type-checks
(no syntax/parse error), keeps 35–37 other obligations verified, and fails
ONLY with real "a postcondition could not be proved on this return path"
errors at the intended obligation sites above. Exit code 4 in all eight cases.
The C1 harness verifies 28/0 on each mutant copy (Dafny admits the model
lemmas in the harness context); non-vacuity is established by the 35–37 other
model obligations verifying.

Restoration: no repository or formal source byte was modified by the campaign
(isolated copies only). Post-mutant clean re-run on the pristine original:
`dafny verify` → 38 verified, 0 errors (exit 0); `dafny audit` → 0 findings —
recorded in W4-STATUS.md (post-restore clean verify/audit).

Evidence class: STRUCTURAL SEMANTIC CONSERVATION (model-level mutants; not
storage/OS safety, not renderer behaviour).
