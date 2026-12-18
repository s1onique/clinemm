# TERMINAL REPORT — ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01

ACT_ID=ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01
ENTRY_HEAD=6bee5b8ae5b0b0d9acf32379e823ba2690727ebb
ENTRY_TREE=7aed1e7bbc8b32e461baa4b04f4687b365e3a89c
ADMISSION=ADMITTED (clean worktree, 0 stashes, no git-operation state, predecessor chain present, R06 manifest SHA-256SUMS verified OK)
ACCEPTED_REPAIRS_CONSERVED=YES (all four repaired mechanisms conserved; no reopen; no production delta)
ALIGNMENT_A01_A09=CLOSED-BY-EXECUTED-EVIDENCE with bounded limitations recorded (see alignment-matrix.md)
MODEL_SHA256=c9b8ec06fdb4a19551278ac799b94d03df8f32ad2fc5196b91a282c7198dd17d
DAFNY_VERIFY=PASS (147 verified, 0 errors, Dafny 4.11.0) EXIT=0
DAFNY_AUDIT=PASS (0 findings) EXIT=0
NO_BYPASS=CLEAN (no assume/axiom/{:verify false}/decreases */extern)
REQUIRED_DECLARATIONS=68 (exact per-row counts L01..R07; REQUIRED_ROW_COUNTS bound)
M01_M08=PASS (killed=8/8 by intended proof-obligation failure)
G01_G04=PASS (controls=4/4 detected incl. productive positive control)
BRIDGE_TESTS=23/23 passed (vitest.config.c5c3c1.ts; numFailedTests=0, numPendingTests=0)
SEMANTIC_WITNESS_TYPECHECK=EXIT=0 (tsc -p tsconfig.c5c3c1.json --noEmit; listFilesOnly includes witness)
WITNESS_IN_PROGRAM=YES
CORRESPONDENCE_ROWS_ESTABLISHED=30 (L01..L08,R01..R07,D01..D09,Q03..Q08)
CORRESPONDENCE_ROWS_PARTIAL=0
CORRESPONDENCE_ROWS_NOT_ESTABLISHED=0
CANONICAL_CORRESPONDENCE_EXIT=0 (fresh nonce fed8132b0bbbc7e6ab508b6f54c8cf9d)
SCOPED_CANONICAL=PASS (TOCA_HANDOFF_QUALIFICATION_VERDICT=PASS, --target toca.committed-handoff-settlement)
UNSCOPED_ADVERSARIAL=NOT_CONCLUDED (see F08 in qualification-matrix.md; attempts 1-4 recorded)
D01_D09=ESTABLISHED by F06 correspondence receipt + F05 witness cases
Q01_Q13=Q03..Q08 ESTABLISHED (formal correspondence); external Q01-Q13 decisions NOT re-executed (unavailable here)
QUALIFICATION_SUBJECT_HEAD=6bee5b8ae5b0b0d9acf32379e823ba2690727ebb
QUALIFICATION_SUBJECT_TREE=7aed1e7bbc8b32e461baa4b04f4687b365e3a89c
FINAL_HEAD=see terminal output (this evidence commit; not self-referential)
FINAL_TREE=see terminal output
SOURCE_DELTA_AFTER_QUALIFICATION=ZERO (no source/test/config/gate change; evidence-only closure)
EVIDENCE_ROOT=.factory/evidence/ACT-CLINEMM-EAC-TOCA-C5-C3-C7-FINAL-CANONICAL-QUALIFICATION-01/
MANIFEST_VERIFICATION=SHA-256SUMS checked against bytes (exit 0)
WORKTREE_STATUS=evidence-only commit; no tracked source dirt
PROTECTED_STASHES=0 conserved
HOST_VERIFICATION_CHILDREN=repository-hygiene (EXIT=0 observed), extension-typecheck (EXIT=0 observed) — host verification requested
REMAINING_LEDGER_ITEMS=root (semantic attestation)
PUSH=NOT_EXECUTED
VSIX_PACKAGING=NOT_EXECUTED_OPERATOR_ONLY
Q14_LIVE=NOT_EXECUTED_OPERATOR_ONLY
TERMINAL_DISPOSITION=D2 DEFERRED_TERMINAL_SETTLEMENT_LIVENESS_PARTIAL
PARENT_TOCA_LIVE_CLOSURE=BLOCKED_PENDING_LIVE_QUALIFICATION
REOPEN_CONDITION=Complete one clean unscoped `bash tools/formal-verification/qualify.sh --adversarial` to QUALIFICATION_VERDICT=PASS on this frozen subject (Elm vendor kernels built, stable TMPDIR, all preconditions now met), then re-freeze and re-run F08; and re-execute the external Q01-Q13 qualification decisions where required. No parent live closure on synthetic evidence.

## Notes

- No source, test, config or gate file was modified in this ACT. The only tree additions are
  this evidence root.
- The sandbox prevented `nix develop` (read-only nix fetcher-cache DB); pinned Dafny 4.11.0
  was used from the system PATH (same version as the pin). Elm kernels were built with the
  pinned Elm 0.19.2 (`/opt/homebrew/bin/elm`).
- F08 attempt failures are documented as environment/interruption causes (TMPDIR removal,
  missing gitignored Elm kernel), not as property failures; the missing Elm kernel was a
  genuine pre-condition gap that was repaired by building the vendor kernels (the previously
  failing real-Elm C09 bridges pass 5/5 afterwards).
