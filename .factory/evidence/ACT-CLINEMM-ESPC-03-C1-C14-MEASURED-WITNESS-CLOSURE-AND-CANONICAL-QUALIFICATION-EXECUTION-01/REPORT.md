# ACT-CLINEMM-ESPC-03-C1-C14 — TERMINAL REPORT (sealed evidence)

ACT_ID: ACT-CLINEMM-ESPC-03-C1-C14-MEASURED-WITNESS-CLOSURE-AND-CANONICAL-QUALIFICATION-EXECUTION-01
Revision: 1 (same ACT_ID, owner, evidence root and CQ subject)
CQ subject: espc02.epistemic-progress-authority
Disposition: D1, subject to the strict CURRENT re-read recorded in FINAL-IDENTITY.txt

## Subject identity

| Role | Commit | Tree |
| --- | --- | --- |
| Session-entry subject observed by the first (refused) canonical invocation | b0b1ddbcad7d776fe648cef8a8b82eec0c08ca8e | 123b9c1c55ed90cfcac0c0bd4c08628ce361c559 |
| QUALIFYING_HEAD (canonical execution subject) | 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6 | 4a483559c7cea61b40c5fdda7439e236b21324a4 |
| Publication commit (index + ACT-owned invocation evidence) | f78ef859d | see git |
| FINAL_HEAD | the first commit containing this sealed report; observed after commit and recorded in FINAL-IDENTITY.txt | |

Custody: tracked/staged worktree clean at every execution and publication
boundary; protected stash and the four foreign prunable worktrees untouched;
no clean/reset/stash, no foreign file incorporated.

Conservation: PRODUCTION_DELTA=NONE, FORMAL_MODEL_DELTA=NONE. Frozen model
hashes unchanged: espc02.epistemic-progress-authority.dfy bbaaa8713f2d771c…
(113 verified), espc02c1.bounded-observation-history.dfy 27bfada113604651…
(58), espc02c1.terminal-absorption.dfy 407951448e41c085… (47). The canonical
receipt binds 564 registered source inputs; before/after digest sets are
identical and the QUALIFYING→FINAL delta is only the accepted-current
publication (accepted-receipts.index.json + this ACT evidence root), which
overlaps no registered input.

Pinned toolchain: Dafny 4.11.0, Z3 4.16.0, Node v22.22.3 from
tools/formal-verification/flake.lock; Bun 1.4.4 at the authorized absolute path;
invocation-local writable XDG_CACHE_HOME.

## W1 — measured registration and receiving controls (qualification-only)

- C14 W1 registration: 77-title R23 apps/vscode roster (55 tool + 22 telemetry,
  12 R23-tagged), measured 318-path tracked seed plus config/setup/stub/generator
  and lock inputs, generated-proto and installed-Zod provenance, AFV artifact
  provenance; receiving omission RED and controls in the typed receiver.
- W3 qualification-only repair (commit 3796b52d8, PRODUCTION_DELTA=NONE): the
  maiden canonical campaign PASSED every phase yet publication was refused by
  the typed receiver with exactly eight AFV diagnostics, because the AFV CLI
  recorded routeProfile=null (artifacts PREPARED, gate-owned route never bound).
  Repair: the incumbent AFV CLI accepts an optional --route-profile request that
  binds the gate-owned SUPPORTED_ROUTE_PROFILE (any other name refused
  UNSUPPORTED_ROUTE before preparation) and persists checkout-relative
  config/baseDir/dist identities; the campaign requests it; the receiver
  requires receipt.routeProfile plus the pinned preparation argv
  (ESPC_SHARED_AFV_ROUTE_PROFILE). Controls: receipt suite 57 pass / 0 fail /
  149 expects; selective+campaign suites 40 pass / 0 fail / 418 expects.

## W3 — canonical nine-phase selective execution

One fresh admitted run at QUALIFYING_HEAD, invocation
espc02-composed-1798304621107-01046ff21eaf, executionCount 15, 237866 ms,
worktreeCleanBefore/After true, preflightFailures [].

All nine ordered phases PASS: PARENT_MODEL, F02_MODEL, F08_MODEL,
PARENT_CORRESPONDENCE, F02_CORRESPONDENCE, SHARED_WITNESSES,
F08_CORRESPONDENCE, PARENT_ADVERSE, CHILD_ADVERSE; derived
FINAL_COMPOSED_QUALIFICATION PASS; verdict COMPOSED_PASS.

- Model phases: 113 / 58 / 47 verified declarations, zero errors and zero
  timeouts; explicit audit with zero findings on each of the three models.
- Semantic mutants: 11 parent + 3 child = 14 named rejections, each Dafny exit 4
  with named semantic diagnostics (parse/type/spawn/signal/timeout not counted).
- SHARED_WITNESSES: the original 16 shared cases plus the measured R23
  population 77/77 (55 tool + 22 telemetry), missingTitles=[] and
  unexpectedTitles=[], with the gate-owned AFV receipt, generated-proto and
  installed-Zod provenance artifacts bound in the same phase.

Accepted canonical CURRENT through the authorized route: index entry
ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-32773f95ab24, acceptanceState
ACCEPTED, receiptSha256
d3c43d42d5d1f71ee46a9b253a8c46fc3d9b6247b854ac6338733f4379511443,
inputFingerprint
b191bad5dc42d131517f63548bdd93f491f0baa82e16561ff5b5c9909d5e1582,
qualifiedSubjectCommit 2f8630b0ae9c13f5810eaee50cbb971b7cf591a6,
qualifiedSubjectTree 4a483559c7cea61b40c5fdda7439e236b21324a4, supersedes
ACC-CQ03-ESPC02-EPISTEMIC-PROGRESS-AUTHORITY-54911181481b (historical receipt
preserved under its original identity). The refused maiden attempt is preserved
unmodified under invocation-b0b1ddbcad7d/.

## Host gates on the qualifying subject

- repository-hygiene: verified, cause executed_check, receipt
  executable-evidence:cmd_my4obsoke8xw8ibu.
- extension-typecheck: verified, cause executed_check, receipt
  executable-evidence:cmd_my4obyzvx7v2rlbd.

## Seal

SHA256SUMS covers every member of this ACT evidence root except itself; every
member was re-read and verified after sealing. Members appended after the seal
(FINAL-IDENTITY.txt and its own manifest) leave this manifest intact.

## Honest limitations

- Stale/dropped consumed artifacts are refused by the typed receiver's
  independent AFV controls (synthetic witnesses), not by corrupting live
  artifacts.
- Generated protobuf outputs and installed Zod files are bound by measured
  hashes/versions in the same phase artifact, not by Git blobs.
- LIVE_CAUSAL_ATTRIBUTION=CAPTURE_INSUFFICIENT; VSIX_BUILD=NOT_EXECUTED;
  INSTALL=NOT_EXECUTED; LIVE_DOGFOOD=OPERATOR_PENDING. No push performed.
