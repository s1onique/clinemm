# ACT-CLINEMM-ALM-03-C6 (W1) — P1 / P6 dispositions and A3c/A4 witnesses

Subject: source HEAD `1eea971fbdbc1ffd85afa1cf056bf76d82183c8e` / tree `8d9e7111465706a15fc69d5d1e4a02aa97cae656`
(equals the installed dogfood `build-provenance.json` `sourceHead`/`sourceTree`).
Evidence class throughout: REAL_PRODUCTION_SEAM / SYNTHETIC_INERT fixture (no OS
process start, no live model call, no operator click).

## P1 — exact direct-argv objective under selected Learn

**Disposition: HONEST RESIDUAL. P1 positive delivery is NOT established.**

- Retained C3 row (`w5-p1-direct-argv.log`, re-run on this subject in
  `c6-w2-gate.log`): command `ls .factory/manifest-index.json`, outcome
  `approved=false, cards=0, pending=0, asks=0, prepare=0, starts=0, chronology=[]`.
- Cause isolated at the real evaluation callback seam
  (`buildSdkControllerEvaluateCommandToolApproval` with the real host
  authorization + Learn admission provider): decision `kind=deny`,
  `reason=authority_not_established`,
  `source=host_workspace_realpath_authority`. The path does not exist at the
  host workspace root, so the objective's scope is genuinely unauthorized.
  **It is therefore not a positive and must not be counted as one.**
- Same-seam authorized direct-argv objectives over existing workspace paths
  (`ls .factory/`, `pwd`, `ls elm/learn-decision-authority/vendor/`,
  `cat package.json`, `head -3 package.json`, `git status --porcelain`,
  `awk/python3/tar/jq/sort/nl/cut/tr/stat/file` over `package.json`) return
  `approved=true`, `decision.kind=allow`,
  `source=host_mode_all_seatbelt_required` — the conserved ordinary ALLOW route
  (the Learn cutover is reached only for ask shadows, FP04). Zero card.
- Out-of-workspace paths (`cat /etc/hostname`, `ls ..`, `head -1 /dev/null`)
  are denied the same `authority_not_established` way.
- What remains required: an **authorized, delivered** bounded exact direct-argv
  objective driven end-to-end through the real receiving gate
  (reserve → decision → prepare → final guard → fixture start → terminal) with
  zero card / pending / wait / operator approval.

## P6 — operator scope (settled in C4)

**Disposition: OPERATOR_ACCEPTED_REFUSAL.** Unsupported non-command ASK routes
under selected Learn return the typed non-interactive refusal
(`learn_selected_route_unsupported_no_card`); zero approval, zero pending,
zero wait, zero operator action, zero unauthorized dispatch. No fake
editor/resource/legacy/web/MCP positive is claimed. The supported authorized
ordinary routes are conserved (A3c/A5 and the receiving-gate positives).

## A3c — selected-Learn COMMAND held at the real authority await, then Learn→OFF

`c6-w1-a3c-a4-probe.log` (narrow temporary probe at the real
`SdkInteractionCoordinator` seam, deleted before commit):

```
ALM03C6_A3C {"settled":true,"approved":false,"reason":"learn_selected_route_unsupported_no_card","asks":0,"pending":null}
```

The occurrence is genuinely held at the authority await
(`evaluateCommandToolApproval` gated by a controlled promise; `settled=false`,
`asks=0` while held), Learn turns OFF, then release → typed stale refusal with
zero card and zero pending. This is the asynchronous witness C4 could not
produce (C4's A3 used a non-command that refused synchronously *before* the
preview await).

## A4 — genuine occurrence-bound ABA (OFF→ON→OFF)

```
ALM03C6_A4 {"abaOrder":"OFF>ON>OFF","settledByActivation":true,
 "staleId":"apv1.session-alm03c6-a3a4.0.1.tc_a4",
 "freshId":"apv1.session-alm03c6-a3a4.0.2.tc_a4_new",
 "replayHandled":false,"approvedAfterReplay":false,
 "reason":"learn_selected_pending_superseded"}
```

The OFF card is settled as a typed refusal at Learn activation; after the ABA
return to OFF, replaying the stale occurrence identity is refused
(`handled=false`, `approved=false`), and a NEW genuine OFF occurrence may ask
with a DIFFERENT occurrence-bound id. This is not the C4 wrong-ID
acknowledgment test.

## Preserved C4 controls (unchanged, re-run on this subject)

A1–A5 (`alm03c4.w1.transitions.test.ts`) 5/5 GREEN. Incumbent ALM-03 regression
over 11 files = **83 tests passed, 0 failed**.
