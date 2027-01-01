# C9 / W6 — fresh Dafny verify, separate audit, oracle execution, original 14 mutants

ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01

Toolchain actually used (observed, this host): `dafny --version` = **4.11.0** at
`/run/current-system/sw/bin/dafny` (matches the historical pin — see
`w6/TOOLCHAIN.md`). Solver identity (Z3 4.16.0 / `VTK_Z3_PATH`) is NOT resolved;
Dafny's bundled solver is what executed. Evidence directory: `w6/formal-mutants/`.

## Fresh verify and SEPARATE fresh audit (both files, direct exits)

| Subject | verify | exit | audit | exit |
| --- | --- | --- | --- | --- |
| model `alm05.typed-policy-refusal.dfy` | `33 verified, 0 errors` | 0 | `Dafny auditor completed with 0 findings` | 0 |
| oracle `alm05.typed-policy-refusal.oracle.dfy` | `1 verified, 0 errors` | 0 | `0 findings` | 0 |

Logs: `model.verify.log`, `model.audit.log`, `oracle.verify.log`,
`oracle.audit.log` + the `*.exit` files (bare direct exit codes).

## Actual oracle execution with the supported backend

`alm05.oracle.runner.ts --out-dir w6/formal-mutants` → confined `oracle-build/`
(both the oracle and the INCLUDED model copied there; nothing written into the
repository worktree):

- backend `dafny run --no-verify --target py`, oracle exit **0**, `oracle.exit`
  = `0`, `executed: true`
- `oracleSourceSha256 fe8e8fd4…` (unchanged), stdout sha `5bcbdcc5…`,
  stderr sha `e3b0c442…` (empty — recorded as an observed fact)
- `oracle.stdout.log`: the **13 D subkeys exactly once** —
  Q01_host_pre_dispatch_refusal, Q02_operator_decline, Q03_tool_failure,
  Q03b_canceled, Q04_forged_untrusted_payload, Q05_unknown_reason,
  Q05b_stale_occurrence, Q05c_stale_generation, Q06_unknown_dispatch,
  Q06b_partial_dispatch, Q06c_started_dispatch, Q14_admitted_unknown_exec,
  Q16_not_host_deny_decision (13 rows, 0 duplicates, 0 foreign rows; the only
  non-row lines are the documented Dafny preamble).

## Original 14 semantic mutants (verbatim substitutions, first-occurrence)

`alm05.mutation.roster.ts --out-dir w6/formal-mutants` → `exit=0`,
`{"rosterSize":14,"killedCount":14,"restoredAll":true,"complete":true}`.

Each mutation is applied ONCE to an isolated copy under `mutant-work/` (deleted
after the run, never committed) and verified with a direct `dafny verify`:

| ID | Obligation | kill cause | changed sha (12) |
| --- | --- | --- | --- |
| M01 | TrustedRefusalProvenance | postcondition | 8b637e69a69a |
| M02 | OccurrenceIsolation | postcondition | 29a5e9536709 |
| M03 | ClosedRefusalDecode | postcondition | e1d038ab6f26 |
| M04 | ResultClassDistinct | postcondition | 146ea500dce0 |
| M05 | NoStartClaimSound | postcondition | 35157755600a |
| M06 | OccurrenceExecutionConserved | postcondition | 298d045d587b |
| M07 | RefusalNoAutomaticRetry | postcondition | a619b20bf151 |
| M08 | NoApprovalEscalation | postcondition | 51a0774aaca6 |
| M09 | RecoveryCannotAuthorize | postcondition | a0b1d17060ae |
| M10 | FreshAuthorityConserved | postcondition | 7f6b7496c9f8 |
| M11 | EquivalenceRequiresWitness | postcondition | c5b393aeb285 |
| M12 | ObjectiveDeliveryAndContinuation | postcondition | ea508de78068 |
| M13 | RefusalProjectionConserved | postcondition | 21e377a23859 |
| M14 | PresentationClassConserved | postcondition | c6b8826c4eb6 |

M14 carries the intended lemma diagnostic: `M14.dfy(433,0): Error: a
postcondition could not be proved on this return path` and the related
postcondition at `(431,31)` — not a first-error-only grep.

A syntax/type/import error, a survived mutant (exit 0), a missing error line, a
non-postcondition cause, a timeout and a missing output are NOT kills (asserted
by the runner and by the content-derived receipt parser).

## Byte-identical restoration and post-restore proof

`restoredAll: true`; model sha `4a63b5c1…` and oracle sha `fe8e8fd4…` are
unchanged after the whole roster (`shasum -a 256` re-read after the run).
Post-restore: model verify `33 verified, 0 errors`, model audit `0 findings`,
oracle verify `1 verified, 0 errors`, oracle audit `0 findings` — all exit 0
(`postrestore.*` logs).

## Delta statement

No semantic model change and no oracle change: both frozen digests are identical
to the inherited C8 values. No oracle input-only vector was added.
