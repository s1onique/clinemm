# ACT-CLINEMM-VE-BRQ-03-C1 — RED/GREEN Discriminator Matrix

Entry subject: `SUBJECT_BEFORE = ae1913c2398a4ace4420b6b1730b1ed20c88bbda` /
`cae62afa972bad72c68744fe80e92317080c773e` (unmodified BRQ-03 module).
Witness runner: `bun 1.4.4` (`$HOME/.bun/bin/bun`), `CLINEMM_EXPERIMENTAL_SANDBOX=off`,
disposable Git fixture with real committed-subject Bun executions.

## 1. W1 RED discriminators — unmodified BRQ-03 module

Source: `red-discriminators.log` (5/5 failed); reference test bytes preserved as
`red-discriminators.reference.test.ts.txt` (temporary file deleted from the source tree).

| ID | Required invariant | RED observation on unmodified module | Defect |
| --- | --- | --- | --- |
| R-A1 | Only exact host-recorded canonical observation/binding can be admitted | Self-consistent forged binding admitted (`Expected "refused", Received "admitted"`) | P0-A |
| R-A2 | Current evidence includes retained structured artifact integrity | Tampered structured artifact admitted (`Expected "refused", Received "admitted"`) | P0-A |
| R-A3 | Host state cannot be changed through returned ordinary value views | Returned `requiredInventory` view push mutated authority state (ownership assertion failed) | P0-A |
| R-B1 | Candidate launch must be under a prior authorization | Pre-authorization candidate executed + captured then admitted (`Expected "refused", Received "admitted"`) | P0-B |
| R-B2 | Current authorization is tied to its own fresh execution occurrence | Candidate from an earlier occurrence admitted under same-scope successor (`Expected "refused", Received "admitted"`) | P0-B |

`R-A3` was reproduced by actual ownership/conservation failure (not marked NOT_REPRODUCED):
the returned establishment/snapshot inventory arrays aliased internal storage.

## 2. W3 GREEN mandatory controls — repaired module

Log: `brq03-c1-witness-tests.log` — **19 pass / 0 fail**, 261 expect() calls, 12.82s,
`EXIT=0`. All real rows are `REAL_PRODUCTION_SEAM`; SYNTHETIC rows are labelled in the
test names.

| Control | Required outcome | Witness (test file line) | Result |
| --- | --- | --- | --- |
| G01 canonical positive | Clean pair, canonical binding intact, authorization<launch<capture, paired evidence only | `G01/G12 ...` line 1272; incumbent `P01 clean pair` line 512 | PASS |
| G02 debt positive | Real completed failing baseline+candidate, known bounded signature match, both absolute non-pass | `P01/P02 ...` line 421 | PASS |
| G03 binding guards | Changed/unbound canonical content or binding fields refused; authoritative original still usable | `G03 binding guards` line 1320 (5 forged shapes + positive control) | PASS |
| G04 retained evidence | Changed/missing manifest or structured artifact refused; original intact positive | `G04 retained evidence` line 1391 (4 tamper/missing + restored) | PASS |
| G05 owned state | Returned views cannot change inventory, observation identity, authorization or terminal facts | `G05 ...` line 1460 | PASS |
| G06 prior execution | Candidate run outside the authorized occurrence cannot be admitted as that occurrence | `G06/NEG-ORIGINAL-P10 ...` line 1529 | PASS |
| G07 exact occurrence | Fresh actual invocation/job correlated; missing/foreign/reused occurrence refused | `G07 exact occurrence` line 1624 | PASS |
| G08 same-epoch supersession | Prior candidate no longer admits; same-source successor executes fresh invocation; fresh successor positive | `G08 ...` line 1680 | PASS |
| G09 replacement/currentness | Replacement clears old comparison; candidate verdict does not advance baseline; currentness at admission | incumbent `P11 ...` line 1106 | PASS |
| G10 domain conservation | Structural/nested case association, terminal refusal, inventory/additive, assurance | `P07` line 728/773, `P08` line 808/829, `P06` line 636, `G10 ...` line 1744 | PASS |
| G11 absolute conservation | Clean absolute receipt accepted; completed failures remain non-pass | `P01/P02` line 421; `P01 clean pair` line 512; `P09` line 948 | PASS |
| G12 credit conservation | No relative/absolute credit, no settlement, no feature activation | `G01/G12 ...` line 1272 (`absoluteCredit=not_issued`, `settlement=not_performed`) | PASS |


## 3. Repaired predecessor tests and bounded independent negative witness

- P10 (line 1004) now encodes the real causal order (authorize -> launch -> capture ->
  admit) and additionally asserts the authoritative original pair still admits after the
  manifest tamper is restored.
- P11 (line 1106) now launches each authorized candidate under its own evaluation
  occurrence and asserts the successor requires a fresh launch.
- Negative witness `NEG-ORIGINAL-P10` is the G06 test (line 1529): it reproduces the
  original incorrect P10 expectation (real candidate executed and captured BEFORE any
  authorization) and asserts the repaired authority refuses the bare subject capture
  (`candidate_launch_association_required`) and refuses the unbound binding
  (`observation_not_host_bound`, `stale_or_foreign_authority`), while the SAME
  authorization still launches and admits its own real candidate.
- Test count change: 11 -> 19 tests in the selected suite (8 added C1 controls); all 11
  predecessor tests retained and converted to the causal flow.

## 4. Causal discriminator / necessity

Paired RED (unmodified) vs GREEN (repaired) observations on the same witness shapes:

- **Canonical-record guard**: R-A1 (forged binding) and R-A2 (tampered artifact) were
  ADMITTED by the unmodified module; the repaired module refuses both in G03/G04 while
  the adjacent positive control (exact canonical binding; restored bytes) is admitted
  under otherwise identical state. The guard independently excludes the P0-A defect.
- **Occurrence-association guard**: R-B1 (pre-authorization run) and R-B2 (prior
  occurrence under successor authorization) were ADMITTED by the unmodified module; the
  repaired module refuses both in G06/G08 while the fresh authorized occurrence is
  admitted in the same test. The guard independently excludes the P0-B defect.
- No canonical source or default gate was weakened for this demonstration; the W1 RED
  run is preserved outside the green gates and the temporary RED test was removed.
