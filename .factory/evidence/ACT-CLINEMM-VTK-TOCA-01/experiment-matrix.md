# ACT-CLINEMM-VTK-TOCA-01 — Experiment and Gate Matrix

Subject (entry): HEAD `392fb03cbdc0c1cfc0641ba484e5e931401f0cf8` / TREE `e96671df6cbae68c7fb131f8773d440499fc1e42`.

| Gate | What | Command | Result | Receipt |
| --- | --- | --- | --- | --- |
| Q01 | Entry/source identity, predecessor reconciliation, seams | git inspection (see recon.md) | ENTRY_HEAD/TREE recorded; predecessor witnesses byte-identical; stashes preserved | recon.md |
| Q02 | Pinned Dafny toolchain + exact model identity; zero errors/timeouts | `dafny verify tools/formal-verification/verification/vtk_toca.terminal-authority.dfy`; formal-verify gate | Dafny 4.11.0.0; model sha256 `70f86bca…e5335`; 52 verified, 0 errors, audit 0 findings | `formal-verify-receipt.txt`, `formal-verify.log` |
| Q03 | T01–T10 + init/induction/frame roster; no vacuous obligations | model lemmas (see model) | 52 verified declarations incl. T01–T10, frames, reachability | `formal-verify.log` |
| Q04 | Assumptions / trust boundary / unsupported / liveness register | document | written | assumptions.md |
| Q05 | Positive reachability / non-vacuity witnesses | harness `H01`–`H22` (23 rows) | exact equality, comparator negative control DETECTED, 23 distinct rows | `formal-verify-receipt.txt` |
| Q06 | C01–C12 correspondence through actual production seams | predecessor production-seam witnesses replayed on this subject | 4 files, 38/38 green, exit 0 | `receipt-toca-predecessor-witnesses-vitest.log` |
| Q07 | C13 necessity + C14 predecessor regression/typecheck debt | C13: NOT_APPLICABLE_NO_REPAIR (no production repair); C14: predecessor witnesses replayed; typecheck in Q11 | partial — see terminal report | logs |
| Q08 | M01–M13 negative controls | NOT EXECUTED in this increment (model-level formal mutants not authored) | NOT_EXECUTED | terminal-report.md |
| Q09 | Canonical scoped VTK gate admits TOCA | NOT REGISTERED in this increment | NOT_EXECUTED | terminal-report.md |
| Q10 | Canonical unscoped VTK gate conserves unrelated targets | NOT REGISTERED in this increment | NOT_EXECUTED | terminal-report.md |
| Q11 | Extension typecheck | `cd apps/vscode && bun run check-types` | see receipt | `receipt-toca-typecheck.log` |
| Q12 | Repository hygiene | `bun run verify:repository-hygiene` | see receipt | `receipt-toca-hygiene.log` |
| Q13 | Applicable regression suite / VTK gate suite | NOT EXECUTED in this increment | NOT_EXECUTED | terminal-report.md |
| Q14 | Exact-subject evidence hashes, production delta audit, stashes | SHA-256SUMS + git audit | see terminal report | `SHA-256SUMS` |
| Q15 | Terminal classification, board update, closure diff | see terminal-report.md | see terminal report | terminal-report.md |

## Honest status classes

- FORMAL_MODEL_VERIFIED: the TOCA transition system (T01–T10, frames, reachability), 52 verified,
  0 errors, no assume/axiom/bypass.
- REAL_PRODUCTION_SEAM (scripted transport): predecessor witness replay, 38/38 green.
- NOT_EXECUTED: M01–M13 mutants, canonical VTK gate registration (Q09/Q10), full regression suite
  (Q13). These are recorded as limitations and drive the terminal disposition.
