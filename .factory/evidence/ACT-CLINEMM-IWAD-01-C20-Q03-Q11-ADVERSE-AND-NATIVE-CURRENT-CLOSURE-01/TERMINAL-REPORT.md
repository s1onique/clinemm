# ACT-CLINEMM-IWAD-01-C20 — Q03/Q11 bindings, native ADVERSE phase and native exact-scope CURRENT

Owner: ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01
Date: 2026-12-31
Terminal decision: **D2 — IWAD01_C20_BOUNDED_Q_ADVERSE_OR_NATIVE_ADMISSION_RESIDUAL**

Residual (exactly one, external, recorded separately, no scope creep): the mandatory
external source gate `extension-typecheck` exits **2** with the same five PRE-EXISTING
TypeScript errors C19 recorded (`apps/vscode/src/sdk/command-job-manager.ts` 2426/2522/2523,
`apps/vscode/src/sdk/vscode-run-commands-tool.ts` 1249,
`apps/vscode/src/sdk/__tests__/darwin-seatbelt-yolo-approval-friction-recon01.c1-inventory.test.ts`
190). `git diff --name-only dd183f79e..HEAD -- <those three files>` is EMPTY, so they
are unrelated to C20 and were NOT repaired here.

IWAD_NATIVE_CQ = **CURRENT** (native exact-scope accepted receipt + strict exit 0)
OVERALL_SOURCE_QUALIFICATION = **NOT_QUALIFIED** (external pre-existing typecheck gate only;
ARTIFACT/INSTALL/LIVE = NOT_EXECUTED, operator-owned; historical attribution
UNAVAILABLE_FROM_TRACE)

All substantive C20 requirements are met: Q03/Q11 subclaims actually asserted on real
seams, 12/12 Q rows independently MET, C6 7/7 + C7 3/3 semantic mutants killed with
zero survivors/equivalent/invalid, all comparator ablations/integrity controls and the
C15 21-case negative population executed with expected outcomes, all four native phases
independently PASS, canonical exact-scope receipt accepted and strict CURRENT exit 0.

## Subject identities (actual, never predicted)

- ENTRY_HEAD `dd183f79e12d69450119138677001930f0c38c29` / tree `2a267dad595fc59c801f14f39bbf4e9538d879f6`
- W1/W2 qualification adapter + Q03/Q11 assertions:
  `8ffe0d10446ce4e5862256b5d962ce314e256aee` / tree `b7e296bce062f21aab51ad13e505649300869fcc`
- native IWAD evidence-root rebind to C20 (C19 root conserved read-only):
  `22e1822d9931723837011943194c79b0963d0def` / tree `fb93de09ae913dd4e4f9500ece5aa569ec3b0e4c`
- P1 descriptor fix (ablated C7 arm argv order):
  `19b9f7be532b4043862adc56c98e4be078091593` / tree `480d8f51dd85b017c99a9cbe65bd45a1ff3359b5`
- P1 refusal evidence preserved + descriptor fix committed:
  **`4008db3b0686d371511bf515dd11d242b6b680c6` / tree `a3cdb2949207c611136c972b76937829fbd21cd7`**
  ← QUALIFYING SUBJECT
- native candidate + canonical accepted-index row:
  `eca5f4e380e7bf483d8b7ba958a3202f100fd6c8` / tree `664da44001b188082dca0a8a7062aba38b813cbe`

## W1 — Q03/Q11 evidence-binding correction

Q03 now binds the REAL profile/activation resolver seams in the incumbent
`apps/vscode/src/sdk/__tests__/dogfood-feature-profile.test.ts` (focused describe
`ACT-CLINEMM-IWAD-01-C20 — Q03 IWAD profile and activation resolver conjuncts`):
Q03-A no-override (stable/public OFF, dogfood ON), Q03-B explicit override precedence
(operator ON wins in stable; operator OFF wins in dogfood), Q03-C unset/unknown/malformed
profile and malformed/unset override fail closed plus preactivation returning false,
Q03-D independent activation of work-plane admission and repository inspection (neither
inferred from the IWAD bit). The C3 explicit ON/OFF composed evidence is retained.

Q11 now binds a real receiving-boundary adversarial case in
`apps/vscode/src/sdk/__tests__/task-work-ledger.initial-work-allocation-determinism01.c3-composed-first-turn.test.ts`
— a lawful committed owner does NOT confer repository-inspection path authority: the
out-of-scope target is refused at the real receiving boundary even with a lawful
committed owner, discloses nothing, and preserves the lawful owned positive; the
ownerless inspect_git / ordinary-operation refusals with ZERO executor entries remain
bound from C19.

Native result (`invocation-4008db3b0686/phases/CORRESPONDENCE_WITNESS/q-coverage.json`):
12 required rows, **qRowsMet 12 / unmet 0**; Q03 9 cases, Q11 6 cases, each bound to
source sha256, Vitest JSON result artifact + digest, and command index.

## W2 — native ADVERSE phase + independent receiver validation

`iwad01.composed.campaign.ts` executes four phases (`c18ExecutedPhases =
[MODEL_VERIFY_AUDIT, ORACLE_GENERATION, CORRESPONDENCE_WITNESS, ADVERSE]`,
`c18DeferredPhases = []`) with per-command expected exits
(`iwad01ExpectedCommandExit`); `iwad01.composed.receipt.ts` re-derives every ADVERSE
outcome from raw rows/receipts (no trust in label, count or hash alone).

| Stage | Actual observed result |
| --- | --- |
| C6 M1–M7 semantic mutants | `ALL_KILLED 7/7`, `survivors []`, `equivalent []`, `invalid []`, intact positive baseline |
| C7 M7a/M7b/M7c model-level mutants | `ALL_KILLED 3/3`, `positiveIntact true`, F4 oracle rows 10 |
| C6 comparator integrity controls | `PASS`, baseline GREEN, 6 deliberate corruptions refused with actual reasons |
| C7 admission ablations MC1/MC2 | intact arms RED, ablated arms GREEN (false acceptance under the removed guard), correct refusal under the intact comparator |
| C15 sensitivity | 21/21 expected outcomes, `allAsExpected true`, one intact GREEN, intended negatives RED with actual exit / verdict / failureCount / sampleFailures |

Phase command counts: MODEL_VERIFY_AUDIT 4, ORACLE_GENERATION 14, CORRESPONDENCE_WITNESS 6,
ADVERSE 15; artifact counts 5 / 18 / 13 / 22.

`invocation-22e1822d9931/` preserves the FIRST native candidate exactly as observed: the
receiver REFUSED it with `PHASE_COMMAND_ARGS ADVERSE:9` / `ADVERSE:13` because the two
ablated C7 arms listed `--receipt` before the `--ablate-*` flag while the runner appends
`--receipt` last. That is the P1 (bounded, one correction), kept as real negative
evidence; the descriptors were corrected in source, never waived in the receiver.

Admission discriminators (SYNTHETIC fixtures over the real snapshot and the actual
validator; never canonical evidence): `w2-admission-tests/admission-suite.log` —
C20-P1 admits a fully populated four-phase candidate only as an admission fixture;
C20-N7 refuses surviving/equivalent/invalid mutant rows and a fabricated baseline even
with recomputed hashes; C20-N8 refuses a false control verdict, an ablated-flag mismatch,
a corrupted C15 population, a foreign/duplicate/reordered ADVERSE population and an
artifact digest mismatch; C20-N9 refuses a dropped Q03/Q11 subclaim and a forged final
PASS with a missing/failed phase. Recorded run: 15 pass / 2 fail / 212 expect().

The two failures are INCUMBENT C17/C19 state assertions that encode the
pre-acceptance world, and the acceptance itself is what invalidates them:
`IWAD01-A2` expects `selectionAction = RUN_CANDIDATE` for a "genuinely unindexed IWAD
subject" (now `REUSE`, the subject is CURRENT) and `IWAD01-A7` expects the committed
accepted index to hold NO IWAD row (it now holds exactly the one C20 row). Both were
GREEN (17 pass / 0 fail / 219 expect) at W2 before acceptance. They are NOT edited here
because `tools/formal-verification/status/selective-requalify.iwad01.test.ts` is inside
the accepted receipt's 519-file source closure — editing it after acceptance would flip
`sourceFreshness` to CHANGED and destroy the qualified CURRENT state. Every receiver
discriminator (P1/N7/N8/N9 and N1–N6, A1, A3–A6) still passes.

## W3 — native four-phase execution, canonical acceptance and strict CURRENT

Single complete native invocation on the exact committed subject
`4008db3b0686d371511bf515dd11d242b6b680c6` (pinned Nix shell: dafny 4.11.0,
z3 4.16.0, node 22.22.3, bun 1.4.4):

```
bun tools/formal-verification/status/selective-requalify.ts \
  --ref 4008db3b0686d371511bf515dd11d242b6b680c6 \
  --execute --select iwad01.initial-work-allocation-determinism \
  --receipt-dir .factory/evidence/ACT-CLINEMM-IWAD-01-C20-Q03-Q11-ADVERSE-AND-NATIVE-CURRENT-CLOSURE-01
```

`w4-host-gates/native-invocation-4008db3b0686.log`: EXIT 0, CANDIDATE_PREPARED →
ACCEPTED → INDEX_PUBLISHED. First (refused) candidate log:
`w4-host-gates/native-invocation-22e1822d9931-p1-refusal.log`.

- receipt `invocation-4008db3b0686/campaign-receipt.json`
  sha256 `84cd743a7f89ae3b2ddd46eb4565ad2ef07a7dd90857df6f7748d1883d1750ba`
- acceptanceId `ACC-CQ03-IWAD01-INITIAL-WORK-ALLOCATION-DETERMINISM-0883cdd982db`
- inputFingerprint `030da28f84de033a10f19fbc3b2d6ed8f4337245e6c0bf0674852042e4a332a8`
- four phases PASS, `finalComposedQualification` PASS with `suppliedByUser false`,
  receipt `productionRuntimeDelta NONE`, `acceptedCurrentClaimed false` (the receipt
  never self-claims CURRENT — the status route decides)
- exactly ONE new row added to `tools/formal-verification/status/accepted-receipts.index.json`;
  the three incumbent composed rows and every historical entry are preserved; the
  mandatory policy is unchanged; frozen C19/C15/C4/C6/C7 evidence, formal models,
  comparators and witnesses are byte-identical (C20 diff confined to the C20 evidence
  root plus `iwad01.composed.campaign.ts`, `iwad01.composed.receipt.ts`,
  `selective-requalify.iwad01.test.ts`, `selective-requalify.ts`,
  `accepted-receipts.index.json` and the two `apps/` test files).

Strict exact-scope freshness on the acceptance commit
(`w4-host-gates/freshness-strict-current.json`, evaluated at
`eca5f4e380e7bf483d8b7ba958a3202f100fd6c8` / tree `664da44001b188082dca0a8a7062aba38b813cbe`):

```
bun tools/formal-verification/status/freshness-status.ts --strict \
  --require iwad01.initial-work-allocation-determinism
EXIT=0
```

`iwad01.initial-work-allocation-determinism` → applicability **CURRENT**, reasons `[]`,
historicalAssurance resolved from the ACCEPTED_INDEX_ENTRY above, sourceFreshness
MATCHED. The global strict cohort is independent and reported separately by the same
run (26 subjects: CURRENT 1, STALE 17, UNKNOWN 6, NOT_QUALIFIED 2); no other subject was
renewed and no freshness label was hand-set. Strict CURRENT was re-verified on the final
evidence commit (see SHA256SUMS / ledger attestation).

## Mandatory host gates (committed subject `eca5f4e380e7bf483d8b7ba958a3202f100fd6c8`)

- `repository-hygiene` (`bun factory/scripts/check-repository-hygiene.ts`):
  **PASS, EXIT=0** — `31283 tracked paths, 0 ephemeral root fixtures, 0 non-portable
  tracked paths`. Log `w4-host-gates/repository-hygiene.log`.
- `extension-typecheck` (`cd apps/vscode && bun run check-types`): **EXIT=2 — NOT PASS**,
  the five pre-existing errors above; the three offending files are byte-identical to
  ENTRY_HEAD, so the failure is external to C20's delta. Not repaired (out of scope).
  Log `w4-host-gates/extension-typecheck.log`.

## Honest limitations

- ARTIFACT / INSTALL / LIVE = NOT_EXECUTED (operator-owned, out of C20 scope).
- Broad lint and the full Vitest suite were deferred by scope; the C20 admission suite
  also shows the two pre-acceptance incumbent state assertions described above.
- Native acceptance + strict CURRENT are a bounded native qualification; overall source
  qualification additionally requires the external typecheck gate, which fails on
  pre-existing errors unrelated to C20.
- Historical attribution UNAVAILABLE_FROM_TRACE.
- No push performed; ledger settlement is not a native receipt and not a host executable
  qualification.
