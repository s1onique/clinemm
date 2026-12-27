# ACT-CLINEMM-IWAD-01-C18 — native ORACLE_GENERATION and CORRESPONDENCE_WITNESS closure

Owner: ACT-CLINEMM-IWAD-01-C18-NATIVE-ORACLE-AND-EXECUTABLE-CORRESPONDENCE-CLOSURE-01
Date: 2026-12-28
Subject executed: `76ae63277a7b7f07d05d7ed61821c6ce8c576d68`
Invocation: `invocation-76ae63277a7b/`

## Native candidate verdict

`COMPOSED_INCOMPLETE` — derived from three PASS phases plus the deliberately
deferred `ADVERSE` phase. Refusal reasons on the receipt are exclusively:
`PHASE_NOT_PASS:ADVERSE:NOT_EXECUTED`, `PHASE_NOT_EXECUTED:ADVERSE`,
`MISSING_COMMAND_IDENTITY:ADVERSE`, `PHASE_FAILURE_REASON:ADVERSE:PHASE_DEFERRED_BY_C18_SCOPE`.

| Phase | Status | Commands | Artifacts |
| --- | --- | --- | --- |
| MODEL_VERIFY_AUDIT | PASS | 4 | 5 |
| ORACLE_GENERATION | PASS | 14 | 12 |
| CORRESPONDENCE_WITNESS | PASS | 2 | 6 |
| ADVERSE | NOT_EXECUTED | 0 | 0 |
| FINAL_COMPOSED_QUALIFICATION | INCOMPLETE | — | — |

No accepted index change. Registered subject remains not CURRENT.

## ORACLE_GENERATION — fresh compiled oracles

Three fresh frozen-witness exports plus four `dafny build --target:js` builds, all
`buildExit=0`, all `runExit=0`:

| Oracle | Harness SHA-256 | Oracle stdout rows | Oracle stdout SHA-256 |
| --- | --- | --- | --- |
| c6-measured (C6 measured 15) | `1aff3bf2…9c64` | 17 | `0cc9b542…f2b4` |
| c6-supplemental (C6 synthetic 10) | `be518241…1c44b` | 12 | `30ca077e…c52` |
| c7-f4 (C7 F4 model-level 10) | `c855aacb…3842` | 12 | `7d90eb68…74ab` |
| c15-runtime (C15 13 + 8) | `8980814b…df61` | 23 | `ddc6bd84…b2fb` |

Every oracle stdout digest equals the corresponding frozen C6/C7/C15 anchor
digest, i.e. fresh compilation from fresh raw rows reproduces the historical
oracle bytes exactly.

## CORRESPONDENCE_WITNESS

- `c7-admission` exit 0 (strict `iwad01c7.correspondence-admission.ts` admission).
- `c15-comparison` exit 0 (unchanged `iwad01c10.runtime-comparison.ts`).
- C7 F4 model-level discriminating roster 10/10 from actual oracle stdout,
  explicitly `modelLevel=true`, `productionCaptureClaim=false`.
- `q-coverage.json` artifact written by the phase.

## Honest limitations (residual, D2-class)

1. `q-coverage.json` binds the phase artifacts and the F4 roster, not a
   per-Q01–Q12 (case → assertion → command/exit → hash → evidence class) row.
   The per-Q assertion binding with unmet-row detection required by W1c is
   therefore **not** satisfied; the Q rows are recorded as a residual obligation
   for C19 rather than claimed as covered.
2. Mandatory host gates `repository-hygiene` and `extension-typecheck` were not
   completed in this run; they remain outstanding obligations.
3. `ADVERSE` and final acceptance remain deferred to C19 by scope.
4. Prior C18 attempt evidence preserved at `/tmp/c18-preserved-invocation-ea33f89487aa`
   and `/tmp/c18-preserved-invocation-ef580aeab218` was not re-custodied into
   this evidence root.

## Custody note

The C17 predecessor evidence root is preserved unchanged (read-only historical
custody); C17's missing SHA256SUMS remains a P2 documentary gap and was not
retro-filled in the predecessor root.
