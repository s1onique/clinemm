# ACT-CLINEMM-ALM-05-C5 — W2 fresh formal verify/audit, executable oracle, exact 14 mutants

Date: 2027-01-01
Subject when run: `bd8c837029d01bb6f9e5f60088dbb4922bd1d574` (W1 + W3a evidence)
Runner: `w2/run-c5-formal.sh` (roster/substitutions VERBATIM from the C4 runner).
Toolchain actually observed: **Dafny 4.11.0**; `z3` is NOT on PATH — the solver
bundled with the Dafny distribution was used (recorded as observed, not assumed).

## 1. Pinned formal inputs (byte-identical to C4)

| File | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` (474 lines) | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| `.../alm05.typed-policy-refusal.oracle.dfy` (109 lines) | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |

The model hash equals the C4-historical anchor. No model, oracle, axiom, predicate or
lemma was added, weakened or changed by this ACT.

## 2. Fresh verify (complete output in `w2/*.log`)

| Target | Exit | Verifier result |
| --- | --- | --- |
| model | 0 | `Dafny program verifier finished with 33 verified, 0 errors` |
| oracle | 0 | `Dafny program verifier finished with 1 verified, 0 errors` |

## 3. Separate fresh audit (full output retained, exit alone not accepted)

| Target | Exit | Full audit output |
| --- | --- | --- |
| model | 0 | `Dafny auditor completed with 0 findings` |
| oracle | 0 | `Dafny auditor completed with 0 findings` |

Zero findings read from the complete audit output, not inferred from the exit code.

## 4. Executable oracle — honest account

- **C# target FAILED in this environment** (`oracle_run_exit=3`): `dotnet build` needs a
  NuGet restore (`NU1301 … api.nuget.org`) and first wrote to `~/.dotnet`
  (`UnauthorizedAccessException … 8.0.424.toolpath.sentinel`, outside the authorized
  workspace). Dependency fetch is prohibited by the ACT and the network is unavailable,
  so the C# route is **not** a lawful or available route here. Recorded as an
  environment limitation, not as an oracle defect.
- **Python target SUCCEEDED** in its own confined directory
  (`w2/oracle-build2`, `dafny run --no-verify --target:py`): `py_oracle_exit=0`, 13
  declared named rows written to `w2/oracle-rows-target-py.txt` — the original 13 D
  roster names: `Q01_host_pre_dispatch_refusal`, `Q02_operator_decline`,
  `Q03_tool_failure`, `Q03b_canceled`, `Q04_forged_untrusted_payload`,
  `Q05_unknown_reason`, `Q05b_stale_occurrence`, `Q05c_stale_generation`,
  `Q06_unknown_dispatch`, `Q06b_partial_dispatch`, `Q06c_started_dispatch`,
  `Q14_admitted_unknown_exec`, `Q16_not_host_deny_decision`.
  Representative observed rows: `Q01` → `POLICY_REFUSED admitted not_started not_executed
  no_retry no_ask no_card no_escalate alt_eligible work_eligible blocker policy_refused`;
  `Q04`/`Q05`/`Q05b`/`Q05c`/`Q16` → `UNKNOWN not_admitted … unknown`;
  `Q06b` → `admitted partial`; `Q06c` → `admitted started`.

## 5. Exact 14 semantic mutants — intended-cause map from COMPLETE diagnostics

Every mutant changed bytes (hash differs from the baseline for all 14, so the exact
substitution matched exactly once), exited `4`, and its verifier log carries the
intended postcondition failure. Locations below are read from the complete
`w2/mutants/Mxx.verify.log` (not from a first-line grep).

| ID | Intended obligation | Exit | Observed error locations |
| --- | --- | --- | --- |
| M01 | TrustedRefusalProvenance | 4 | 171 (ensures !AdmittedRefusal(c)) |
| M02 | OccurrenceIsolation | 4 | 189 |
| M03 | ClosedRefusalDecode | 4 | 200 |
| M04 | ResultClassDistinct | 4 | 223 (ensures TrustedClass(c) == PolicyRefused) |
| M05 | NoStartClaimSound | 4 | 257 (ensures c.dispatch == NotStarted), 264 |
| M06 | OccurrenceExecutionConserved | 4 | 282 (ensures !BatchNoStart([refused, sibling])), 290 |
| M07 | RefusalNoAutomaticRetry | 4 | 301 (ensures !…retrySameAction), 308, 399 |
| M08 | NoApprovalEscalation | 4 | 321 |
| M09 | RecoveryCannotAuthorize | 4 | 332, 340 |
| M10 | FreshAuthorityConserved | 4 | 351 |
| M11 | EquivalenceRequiresWitness | 4 | 368 |
| M12 | ObjectiveDeliveryAndContinuation | 4 | 384 |
| M13 | RefusalProjectionConserved | 4 | 414 |
| M14 | PresentationClassConserved | 4 | 209, 238, **433** |

**14/14 intended kills, 0 survivors, 0 unavailable IDs.** The M14 case preserves the
C4-observed shape: the FIRST failure belongs to another lemma (209
OperatorSentenceNotPolicy), while the intended `PresentationClassConserved` failure is
present at line 433 — the ACT's requirement that the intended matching diagnostic be
shown without altering the mutation or grepping only the first line. The map matches
C4's independent review exactly (including M14's 209/238/433).

Mutated hashes (baseline `4a63b5c1…` restored afterwards):
M01 `8b637e69…`, M02 `29a5e953…`, M03 `e1d038ab…`, M04 `146ea500…`, M05 `35157755…`,
M06 `298d045d…`, M07 `a619b20b…`, M08 `51a0774a…`, M09 `a0b1d170…`, M10 `7f6b7496…`,
M11 `c5b393ae…`, M12 `ea508de7…`, M13 `21e377a2…`, M14 `c6b8826c…` (full digests in
the per-mutant runner output).

## 6. Restore and post-restore re-verification

- `RESTORED 4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` — `RESTORE_OK`
  (byte-identical to the committed model).
- Post-restore verify: model exit 0 → `33 verified, 0 errors`; oracle exit 0 → `1 verified, 0 errors`.
- Post-restore audit: model `0 findings`; oracle `0 findings`.

Isolated mutant copies live only under `w2/mutants/`; nothing in `tools/` was left
mutated and no mutant is a default gate input.
