# ACT-CLINEMM-VTK-08-C8-C1 — terminal report

ACT_ID=ACT-CLINEMM-VTK-08-C8-C1-PRODUCTION-MUTATION-DETAIL-INTEGRITY-CLOSURE
TERMINAL_DISPOSITION=D1 VTK08_COMPLETION_ADMISSION_V3_SOURCE_QUALIFIED
PARENT_VTK08_DISPOSITION=D1 (completion-authority source/formal coding track; conserved from C8, not reopened)
PREDECESSOR=ACT-CLINEMM-VTK-08-C8-PRODUCTION-MUTATION-PRODUCER-AND-FINAL-CANONICAL-CLOSURE (conserved)
PURPOSE=BOUNDED_QUALIFIER_INTEGRITY_CORRECTION
ENTRY_HEAD_TREE=f7fca0b640f3c66f249db1e7fd837b5ffa409fc5 / 80b2569c874a8892a83db3d299da9d15b74b5438
C8_CUSTODY=C8 evidence manifest verified 40/40 OK at entry and again after closure; C8 root untouched; the reported 11 untracked JSON reports under apps/vscode/.factory/evidence/ACT-CLINEMM-VTK-08-C8-... do not exist (path absent) - nothing to archive, nothing deleted or moved
EARLIER_UNTRACKED_REPORTS_DISPOSITION=ABSENT (no such directory; no untracked file existed anywhere: `git status --porcelain --untracked-files=all` = 0 lines before and after)
QUALIFICATION_SUBJECT_HEAD_TREE=d90d9298a5563fe67e4f96c2b06f612dc6d865f9 / 36e1411cbff4563ca20bdf126cb7cf87225c59f0
EVIDENCE_CLOSURE_HEAD_TREE=(evidence-only commit; recorded in the final response, not self-referentially)
PRODUCTION_RUNTIME_SOURCE_DELTA=0
PRODUCTION_SEMANTIC_DELTA=0
DAFNY_MODEL_DELTA=0 (C5 model sha256 d620d6ab5bfc2f29e916d746e0976a895352b13dc740ae8102721c94e243e0c6 unchanged)
QUALIFIER_TOOLING_DELTA=BOUNDED_AUTHORIZED (3 files: producer exact-byte digest + write order; gate independent detail-byte verification; K06-A..F controls)

## The defect corrected (K06 evidence binding)

* Producer `tools/formal-verification/verification/vtk08c7.production-mutants.ts`
  emitted `VTK08C7_PRODUCTION_DETAIL_SHA256=sha256(detail.join("\n"))` but wrote
  the detail file with an ADDITIONAL terminal newline, so the receipt digest was
  not the SHA-256 of the stored bytes.
* Gate `tools/formal-verification/gate/vtk-qualify.ts` checked only that the
  detail name equalled `production-mutants-detail.txt` and that the digest had 64
  hexadecimal characters. It never read the file. An arbitrary well-formed wrong
  digest, or a missing/tampered artefact, passed the receipt check.

Correction: the producer serialises the detail content ONCE into the exact byte
sequence it writes, hashes those bytes with the incumbent `sha256` helper, writes
the detail artefact BEFORE the receipt, and emits that digest. The gate adds
`vtk08VerifyProductionDetailIntegrity()`, called from `executeVtk08ExternalGate`
after child exit zero and receipt validation for the production-mutation layer:
it resolves the REGISTERED fixed filename under the invocation-owned output
directory (never a receipt-supplied path), refuses an absent, non-regular, empty,
unreadable or escaping-symlink artefact, hashes the RAW bytes and refuses any
mismatch at the scoped `VTK08_PRODUCTION_DETAIL_INTEGRITY` boundary. Subject
identity, producer observation, unique required roster, fresh execution,
baseline/restored positive and exit checks are unchanged.

## Observed results

K06_RED=captured on the UNMODIFIED gate source: `bun test tools/formal-verification/gate/vtk-qualify.test.ts` exit 1, 83 tests, 6 failures, K06-B/C/D/E/F each `Expected "VTK08_PRODUCTION_DETAIL_INTEGRITY" / Received null` (incumbent ACCEPTED the bad binding); K06-A matching positive control passed (logs/k06-red.log)
K06_A_F=GREEN: K06-A ACCEPT, K06-B REFUSE wrong valid 64-hex digest, K06-C REFUSE one mutated byte, K06-D REFUSE missing / directory / escaping symlink, K06-E REFUSE terminal-newline-only change, K06-F REFUSE damaged then ACCEPT restored (logs/k06-green.log, logs/gate-suite-committed.log)
ACTUAL_DETAIL_FILE_SHA256=4aed454e7b3d00f0c684aed8a5009b9fcb3a584985f92bc7283c330a8a490deb (13434 bytes, last byte 0x0a; logs/layers/production-mutants-detail.txt)
ACTUAL_RECEIPT_DETAIL_SHA256=4aed454e7b3d00f0c684aed8a5009b9fcb3a584985f92bc7283c330a8a490deb (VTK08C7_PRODUCTION_DETAIL_SHA256 in logs/layers/production-mutants-receipt.txt)
ACTUAL_DETAIL_BINDING=EXACT (receipt digest == independent `shasum -a 256` of the emitted detail bytes, verified BEFORE archival; the archived copy hashes identically)
CANONICAL_TARGET_COMMAND_EXIT_VERDICT=`bash tools/formal-verification/qualify.sh --target vtk-08-completion-admission` (VTK08_RUN_OUT=/tmp/vtk08c1/canonical/run1 fresh, out-of-repo) exit 0 / VTK08_QUALIFICATION_VERDICT=PASS / VTK_CANONICAL_QUALIFICATION=PASS; VTK08_SUBJECT_HEAD/TREE = the committed corrected subject; three layers EXECUTED fresh on the same HEAD/tree (logs/canonical-target-run1.log, logs/canonical-receipt.txt)
DAFNY_VERIFIED_ERRORS=67 verified / 0 errors (Dafny 4.11.0, budget 120s)
REAL_WITNESS_PASSED=33/33 (VTK08C7_WITNESS_REQUIRED_PASSED=33/33, TESTS_TOTAL=33, TESTS_FAILED=0; suites 4/4, 3/3, 11/11, 15/15)
MODEL_MUTANTS_KILLED=9/9 (M01,M02,M03,M04a,M04b,M05,M06,M07,M08; baseline PASS, restored baseline PASS)
PRODUCTION_MUTANTS_KILLED=9/9 (M01,M02,M03,M04,M05,M06,M07,M07-per-job,M08; baseline PASS, restored positive PASS; SUBJECT_DRIFT=NONE, WORKTREE_CONSERVED=YES)
GATE_REGRESSION=83 pass / 0 fail (77 incumbent conserved + 6 new K06 controls), run on the committed subject
G01=PASS (repository hygiene exit 0, 19541 tracked paths, 0 ephemeral root fixtures; logs/g01-repository-hygiene.log)
G02=PASS (extension check-types exit 0: protos + tsc + compat + webview; logs/g02-extension-check-types.log; tracked worktree still clean afterwards)
G03=PASS (gate suite 83/83; classifier controls conserved)
G04=PASS(bounded, conserved from C6) G05=PASS G06=PASS(33/33) G07=PASS(9/9 model + 9/9 production, restored positive) G08=PASS (K01-K08 + K06-A..F) G09=PASS
HOST_VERIFIED_RECEIPTS=repository-hygiene (executable_evidence, verified), extension-typecheck (executable_evidence, verified)
MANDATORY_OUTSTANDING=(reconciled in the ledger; see the final response)
MANIFEST_VERIFIED_AFTER_COMMIT=PASS
WORKTREE_STATUS=CLEAN_TRACKED (only the untracked evidence root before the evidence-only commit; no tracked modification)
PROTECTED_STASHES_CONSERVED=yes (no stash created, popped or modified; `git stash list` empty before and after)
LIVE_QUALIFICATION=NOT_EXECUTED
GLOBAL_CARDINALITY=NOT_ESTABLISHED_BY_THIS_ACT
DOGFOOD=INDEPENDENT
ASSURANCE_LEVEL=bounded offline real-production-seam correspondence + formal model proof (conserved from C8)
FIRST_UNESTABLISHED_BOUNDARY=live qualification and global completion cardinality (explicitly out of this ACT)
REOPEN_CONDITION=none for this correction; a future LIVE or global-cardinality obligation is a separate ACT
CODING_STATUS=CLOSED (D1)

