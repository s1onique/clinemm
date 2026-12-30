# ALM-05 W2 — Dafny verification and 14 named semantic mutants

Date: 2026-12-31 · Short ID: ALM-05 · Dafny `4.11.0`

## Deliverables

| Path | Role |
| --- | --- |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | additive ALM-05 proof model (33 verified, 0 errors) |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | executable oracle roster (1 verified, 0 errors) |
| `.factory/evidence/ACT-CLINEMM-ALM-05-.../w2/run-mutants.sh` | mutant runner (isolated copies, byte-identical restore) |
| `.factory/evidence/ACT-CLINEMM-ALM-05-.../w2/mutant-results.txt` | actual exit codes, hashes and diagnostics |
| `.factory/evidence/ACT-CLINEMM-ALM-05-.../w2/mutants/M01..M14.dfy` | the 14 isolated mutant copies |

No incumbent ALM-03 model, oracle, mutant roster, corpus entry or frozen
qualification evidence was modified.

## Verification (actual, on the committed bytes)

```
dafny --version                      -> 4.11.0
dafny verify alm05.typed-policy-refusal.dfy        -> 33 verified, 0 errors
dafny verify alm05.typed-policy-refusal.oracle.dfy -> 1 verified, 0 errors
dafny run alm05.typed-policy-refusal.oracle.dfy --target py -> 13 deterministic rows
```

(The `--target cs` path could not build: the sandbox denies
`~/.dotnet/8.0.424.toolpath.sentinel`. The `--target py` backend produced the
same rows. Recorded as an environment limitation, not a model result.)

Model bytes: `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e905...`
(see `mutant-results.txt` for the full ORIGINAL / RESTORED hashes; they are
identical and `RESTORE_OK` is printed.)

## The 14 named mutants (all KILLED by their intended obligation)

Each mutant is an isolated copy with exactly ONE source mutation. The
discriminator is a **postcondition failure on the intended lemma** — not a
syntax error, not a type error, not a timeout.

| ID | Obligation | Mutated source | Result |
| --- | --- | --- | --- |
| M01 | TrustedRefusalProvenance | drop `c.fromHostDecision &&` from `AdmittedRefusal` | exit=4, postcondition failure at the provenance lemma |
| M02 | OccurrenceIsolation | drop the occurrence/generation gates | exit=4, postcondition failure |
| M03 | ClosedRefusalDecode | drop `c.reasonKnown &&` | exit=4, postcondition failure |
| M04 | ResultClassDistinct | `TrustedClass` admitted branch returns `ToolFailure` | exit=4, postcondition failure |
| M05 | NoStartClaimSound | drop `&& c.dispatch == NotStarted` from `NoStartClaimAdmissible` | exit=4, 2 errors |
| M06 | OccurrenceExecutionConserved | `BatchNoStart`: `forall` -> `exists` | exit=4, 2 errors |
| M07 | RefusalNoAutomaticRetry | admitted recovery plan sets `retrySameAction := true` | exit=4, 3 errors |
| M08 | NoApprovalEscalation | admitted recovery plan sets `askUser := true` | exit=4, postcondition failure |
| M09 | RecoveryCannotAuthorize | `ExecAdmitted` becomes `|| true` | exit=4, 2 errors |
| M10 | FreshAuthorityConserved | `FreshBlocked := priorRefusal && freshAuthorityEstablished` | exit=4, postcondition failure |
| M11 | EquivalenceRequiresWitness | `SuppressEquivalent := equivalentProven` | exit=4, postcondition failure |
| M12 | ObjectiveDeliveryAndContinuation | `ObjectiveDelivered := true` | exit=4, postcondition failure |
| M13 | RefusalProjectionConserved | admitted projection sets `humanDirectedInstruction := true` | exit=4, postcondition failure |
| M14 | PresentationClassConserved | `PresentationLabel` also returns `"policy_refused"` for `OperatorDeclined` | exit=4, 3 errors |

14/14 killed. `RESTORE_OK` — the model file was restored byte-identically after
the run (ORIGINAL hash == RESTORED hash) and re-verified GREEN afterwards.

## Honest scope of the formal result

The model is a SCOPED ABSTRACTION over host-supplied facts. It proves the
admission / projection / recovery RULES. It does NOT prove physical process
dispatch, the actual serialized bytes, or live UI rendering — those remain host
obligations (the W3 D/E/R/V/T arms), and the W3 executable arms are NOT
discharged in this session (missing node/bun runtime).

No `assume`, no `axiom`, no `{:verify false}` and no weakened options are used.

## Independent audit scan (actual)

```
grep -n 'assume|axiom|verify false|{:verify' alm05.typed-policy-refusal.dfy \
                                          alm05.typed-policy-refusal.oracle.dfy
-> (no matches; AUDIT_SCAN_DONE printed)
```

Zero findings. The model and the oracle both verify on the committed bytes with
`dafny 4.11.0`. NOTE: this audit is the mechanical soundness scan; a separate
host-side audit receipt was NOT issued in this session (no host Dafny
qualification route was invoked), so the CQ receipt/admission is NOT claimed.

