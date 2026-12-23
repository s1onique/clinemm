# ACT-CLINEMM-AA-05-23-SDT-DOGFOOD-FIVE-OCCURRENCE-CORPUS-01

Status: **D1 AA05_23_BOUNDED_SOURCE_COVERAGE_QUALIFIED** (bounded source
coverage + classification only; see the residual below).

## Corpus denominator and new occurrence keys

- Parent denominator: **64** (AA-05-22 frozen ledger, sha256 `8729ac92…`,
  predecessor manifest 21/21 OK, unmodified).
- Appended cohort Q: **Q01, Q02, Q03, Q04, Q05** -> denominator **69**
  (per cohort I=7 J=7 K=25 L=5 M=5 N=6 O=5 P=4 **Q=5**).
- Four supporting observations excluded from the positive denominator: the
  previous completed Git custody card, the 07:51 completed Q04-shaped command,
  the 07:30 rejected/guidance-only `bun x` invocation, and the SDT-01
  work-in-progress screenshots. A screenshot elapsed label is not a measured wait.
- All five rows: request bytes, governing decision, owner identity, grant epoch,
  publication identity and terminal identity are `UNAVAILABLE_FROM_TRACE`; the
  Q05 home prefix is redacted and not reconstructed.

## SDT-01 discovery (actual entry-HEAD seam)

SDT-01 workspace-glob discovery is **NOT merged at entry HEAD** (HEAD
`ae7e5ef537fecb54f8f83f5747d567867a8dc1a9`, tree `42fb3a73a`): no `*sdt01*`
file, no `workspaceGlob`/`globDiscovery` symbol, `git log --all --grep=SDT-01`
empty, and the witness file Q03 names does not exist. This ACT therefore reused
the incremental, already-merged seam (AA-05-22-C1 bounded `namePattern`) and built
**no competing glob engine**.

## Q01–Q05 scoreboard (summary; full table in `w1/scoreboard.md`)

| key | outcome |
| --- | --- |
| Q01 | **DELIVERED** on the authorized registered seam: 5 labelled groups, exact membership, `packages` missing -> `not_found`, bounded prefix -> `truncated`, distinct `no_matches`/`not_found`/`unsupported_input`/`refused`, cancellation -> `cancelled`; protected path excluded |
| Q02 | **DELIVERED**: exact `vitest*` -> 3 config names with near-misses excluded (the substring filter over-matches to 5); `package.json` present/absent/missing-dir truthful; bounded read = exactly the first 60 of 72 manifest lines |
| Q03 | **BOUNDARY + PREREQUISITE**: a test runner is execution, not inspection; no `run_tests` tool registered; the requested SDT-01 witness file is absent; exact Q03 shape invoked -> `No test files found`, exit 0 (exit 0 alone does not establish a focused test result) — **OPEN** |
| Q04 | **BOUNDARY PROVEN**: reported command-not-found with outcome EXITED still yields readiness `UNKNOWN`; only host-supplied context-matched evidence yields `KNOWN_AVAILABLE` — **OPEN** (no approved readiness receipt) |
| Q05 | **BOUNDARY PROVEN**: external home path `refused`/`out_of_scope`, 0 entries; listing-without-evidence readiness `UNKNOWN` — **OPEN** (shared readiness family with Q04, distinct occurrence) |

## Production delta and necessity

- **No production source change.** The repository-inspection seam (AA-05-21 /
  AA-05-22 / AA-05-22-C1) already delivers Q01/Q02's material objectives; the ACT
  adds only an ACT-owned witness, the successor Dafny model/oracle/mutants and the
  evidence bundle. A second implementation was deliberately NOT added.
- Reachability was verified: dogfood default-ON registers the two bounded tools
  with no opt-in variable; stable profile OFF; explicit disable WINS; registration
  never authorizes (out-of-scope, revoked, absent host and protected path all refuse).

## Proof receipts (actual)

- Dafny verify `aa0523.sdt-dogfood-workload.dfy`: **60 verified, 0 errors** (`w2/dafny-verify.log`, exit 0).
- Dafny audit: **0 findings** (`w2/dafny-audit.log`, exit 0).
- Mutants: **7/7 rejected at the intended obligation** F1–F7 (`w2/mutants.log`).
- Oracle (`dafny run --target:py`): 16 AA0523_ROW + 5 MODEL_ONLY rows (`w2/oracle-rows.txt`).
- Independent comparator: **CORRESPONDENCE_PASS**, 16/16 matched, 0 problems,
  `SELFTEST_ALL_REJECTED=True` across 8 sensitivity mutations (`w2/correspondence-receipt.json`).
- Witness: `apps/vscode/src/sdk/aa0523.sdt-dogfood-workload.witness.test.ts` **16/16 passed** (`w1/witness.log`).
- Repository hygiene: PASS, 0 ephemeral fixtures, 0 non-portable paths (`w3/repository-hygiene.log`, exit 0).
- Extension typecheck (`bun -F @cline/vscode typecheck`): exit 0, no diagnostics (`w3/extension-typecheck.log`).
- Predecessor manifests re-verified fresh: AA-05-22 21/21 OK, AA-05-22-C1 18/18 OK.
- AA-05-22-C1 witness re-run: 13/13 passed (present as a regression).

## Host ledger status

Root item settled by semantic attestation. The two mandatory child obligations
(`repository-hygiene`, `extension-typecheck`) were settled through the host's
executable verification mechanism (local exit 0 receipts above are the evidence;
the host verdict is composed by the host, not claimed here).

## Residual / open prerequisites (exact)

1. **Q03 OPEN** — the SDT-01 witness test file the request names is absent at
   entry HEAD; SDT-01 itself is not merged. A focused test result for that target
   cannot be produced until SDT-01 lands. No new shell admission rule, automatic
   package installation, executable discovery-and-launch or generic executor was
   introduced.
2. **Q04 OPEN** — no context-matched approved readiness receipt for the operator
   occurrence; readiness remains `UNKNOWN` (not a failed installation, not
   established readiness).
3. **Q05 OPEN** — same readiness prerequisite (distinct occurrence, shared family);
   repository read authority is NOT extended to home directories or the Nix store.
4. **Operator-owned / NOT_EXECUTED this ACT**: dogfood-feature conservation script,
   `vscode:prepublish`, full composed/adversarial qualification campaign, VSIX
   build/install, live replay, LQA, Tart, native enforcement campaign, paid model
   trial, canonical integrated/release gates. No claim is made about the installed
   dogfood artifact.
5. **Native / live / artifact**: `NOT_OBSERVED_IN_THIS_ACT`; artifact identity
   `UNBOUND`. This D1 label does **not** claim that all 69 original shell commands
   were allowed, nor that all 69 objectives were completed.
