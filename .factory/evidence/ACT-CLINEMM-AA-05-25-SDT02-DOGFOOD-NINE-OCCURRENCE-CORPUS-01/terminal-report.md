# ACT-CLINEMM-AA-05-25-SDT02-DOGFOOD-NINE-OCCURRENCE-CORPUS-01

Disposition: **D1 AA05_25_BOUNDED_RECON_SOURCE_QUALIFIED** (bounded source coverage only).

Epic AA-05 — practical dogfood workloads. Date 2026-12-24.
Related: SDT-01, SDT-02-C1, AA-05-24-C2.

## Verified denominator

* Predecessor corpus (frozen, unmodified): AA-05-23 ledger, 69 rows, sha256
  `19b6ede6a6974b8e11f13a316c3ca63ae24bb587ab71a86d79ea0952597dd14d`
  (I=7 J=7 K=25 L=5 M=5 N=6 O=5 P=4 Q=5).
* Appended cohort **R = 9**: R01..R09, nine DISTINCT keys, none colliding with a
  predecessor key.
* **Verified consumption denominator = 78**
  (`I=7 J=7 K=25 L=5 M=5 N=6 O=5 P=4 Q=5 R=9`).
* Supporting observations (completed command cards of pending shapes, the
  wildcard no-match error, the readiness-UNKNOWN toolchain text, the prior
  completed Git custody card, the partially visible 01:34 error) are recorded
  as supporting observations and are **excluded** from the denominator; they are
  never bound to a pending occurrence by chronology or shape.
* Every trace-bound field stays `UNAVAILABLE_FROM_TRACE`; waits `UNKNOWN`;
  artifact identity `UNBOUND`. No redacted byte was reconstructed.

## Nine-key scoreboard (detail in `w1/scoreboard.md`)

| key | outcome |
| --- | --- |
| R01 | **DELIVERED** for custody facts (worktrees, primary, four operation markers, HEAD/tree identity); **OPEN** for the LAST FIVE COMMITS (not expressible in the incumbent schema; no generic Git command interface added); toolchain lookup/PATH = **BOUNDARY** |
| R02 | **DELIVERED** for the filtered AA-05-24 / SDT evidence roster and the bounded evidence-doc name discovery; external home / Nix profile = **BOUNDARY** (`refused`/`out_of_scope`) |
| R03 | **DELIVERED** for the bounded 80-of-96-line report read and the SDT-02 roster; PATH assignment, version commands and external inventory = **BOUNDARY** (readiness `UNKNOWN`) |
| R04 | **DELIVERED** for the bounded evidence reads and the filtered SDK source inventory (case-sensitive default, explicit fold, unsupported pattern shapes refused); Homebrew metadata = **BOUNDARY** |
| R05 | **DELIVERED** for the manifest script-key preview, both script inventories and the exact bounded `*.dfy` discovery with dependency exclusion by the READ BOUNDARY; limit 2 -> `truncated`/`limit` |
| R06 | **DELIVERED** for the formal-verification inventory and the explicit exclusion patterns; **OPEN** for an EXACT EXHAUSTIVE content search (content search is a bounded approximation, never exhaustive) |
| R07 | **DELIVERED** — exact directory groups (client/diff/env/workspace; diff=2, workspace=1); a missing group is an explicit `not_found` distinct from `no_matches` |
| R08 | **DELIVERED** for the RUNNING host identity via the runtime-owned hostbridge fact; installed-application / profile search = **BOUNDARY** (an installed directory or wildcard match cannot certify which editor is running) |
| R09 | **DELIVERED** for the running host identity incl. version; exact bundle commit/date/digest or another installation = **OPEN** (requires targeted operator-authorized evidence; reported `unsupported`) |

No mixed occurrence is labelled complete because one repository-read component
succeeded. No approval-friction improvement is claimed: no comparable live
measurement exists (source fixtures only).

## Actual production delta and necessity

**No production source change.** Every in-scope material objective that is
reachable is delivered by the INCUMBENT registered seams at the committed
source identity:

| seam | source |
| --- | --- |
| `list_repository_files`, `inspect_git` | `apps/vscode/src/sdk/repository-inspection-tool.ts`, `repository-inspection.ts` |
| `glob_workspace_files` (SDT-01, now merged) | same files + `glob-discovery-decision.ts` |
| `read_files` bounded preview | `@cline/core` `createReadFilesTool` / `createFileReadExecutor` |
| readiness classification | `apps/vscode/src/sdk/toolchain-readiness-diagnostic.ts` |
| active-host identity | `apps/vscode/src/hosts/vscode/hostbridge/env/getHostVersion.ts` |

This ACT adds only: the successor corpus ledger (78 rows), the ACT-owned
real-seam witness `apps/vscode/src/sdk/aa0525.sdt02-recon-workload.witness.test.ts`,
the additive Dafny model `tools/formal-verification/verification/aa0525.sdt02-recon-workload.dfy`,
its compiled oracle harness, the eight semantic mutants and the evidence
bundle. Necessity of the no-change decision: the witness drives the REAL
tool registration, host adapter, read authority, readiness seam and hostbridge;
all deliverable sub-objectives pass without a source change, and the three OPEN
objectives are structural (schema, exactness, external evidence) rather than a
reproducible defect in an owned surface. No second glob engine, readiness
provider or host-identity subsystem was introduced.

## Reachability and authority (verified)

Dogfood profile alone registers the three bounded tools with NO opt-in
variable; the stable profile stays OFF; an explicit operator disable wins;
registration never authorizes (out-of-scope, parent escape, revoked authority
and the protected path all refuse; `filteredProtectedCount >= 1`). No general
shell approval, no arbitrary read grant, no shell-to-tool translation.

## Proof receipts

| receipt | result |
| --- | --- |
| `dafny verify aa0525.sdt02-recon-workload.dfy` | **43 verified, 0 errors** (`w2/dafny-verify.log`) |
| `dafny audit` | **0 findings** (`w2/dafny-audit.log`) |
| semantic mutants | **8/8 rejected at the intended obligation** (`w2/mutants.log`); base reverified 43 verified / 0 errors |
| oracle (`dafny run --target:py`) | 27 `AA0525_ROW` rows (`w2/oracle-rows.txt`) |
| independent comparator | **CORRESPONDENCE_PASS**, 27/27 matched, 0 problems, `SELFTEST_ALL_REJECTED=True` across 9 mutation classes (`w2/correspondence-receipt.json`) |
| real-seam witness | **27/27 passed** (`w1/witness.log`, 27 `AA0525_OBS` rows) |
| `bun run verify:repository-hygiene` | **PASS** (`w3/repository-hygiene.log`) |
| `bun -F @cline/vscode typecheck` | **exit 0**, no diagnostics (`w3/extension-typecheck.log`) |

Trusted boundary (explicit): Dafny verifies the classification/decision
relations only. String matching, the real tool binaries, `execFile`/Git
behaviour, the host clock, the editor binary and OS enforcement are OBSERVED,
never proved by this model.

## Open prerequisites (exact)

1. **R01 last-five-commits OPEN** — the incumbent `inspect_git` fact domain does
   not express history and the input schema is strict (`count`/`history`/
   `gitArgs`/`path` -> `refused`/`request_invalid`). Requires the owning
   structured Git capability track; NO generic Git command interface and NO
   widened shell admission was added.
2. **R06 exact exhaustive content search OPEN** — the incumbent content search
   is a bounded approximation. An exact exhaustive claim would need its own
   authority/contract; not simulated here.
3. **R09 bundle commit/date/digest and other-installation identity OPEN** — the
   runtime-owned surface exposes only appName/platform, host version, client
   kind, extension version and remote name. The remaining facts require
   targeted operator-authorized evidence.
4. **R01..R04 readiness (AA-05-24 / AA-05-24-C2)** — the C2 verification
   producer exists in the tree (AA-05-24-C2 D1), but no operator-triggered
   verification receipt exists for the operator occurrences, so readiness stays
   **UNKNOWN**. Discovery, configured identity, directory presence and
   version-looking text were all shown NOT to establish readiness; the existing
   diagnostic was exercised through its ordinary path.
5. **SDT-02-C1** — the displayed-context ACT is not merged/qualified here; this
   ACT makes no claim about revision-conditional editor mutation authority, the
   formatter or its qualification.
6. **Operator-owned / NOT_EXECUTED in this ACT**: dogfood-feature conservation
   script, `vscode:prepublish`, full adversarial qualification, VSIX build /
   install, packaging, LQA, Tart, native enforcement, live replay, paid model
   trial. No claim is made about the installed dogfood artifact.

## Scope disclaimer

This D1 label does **not** assert that the 78 original commands were allowed,
that 78 objectives were completed, or that any prompt reduction was measured.
It reports bounded source coverage, the corpus append and the exact open
prerequisites above.

## Ledger settlement and installed/live status

Root item settled by semantic attestation with evidence references; the two
mandatory child obligations (`repository-hygiene`, `extension-typecheck`) are
host-verified executable obligations (local exit-0 receipts in `w3/`).
Installed / live status: `NOT_OBSERVED_IN_THIS_ACT`; artifact identity `UNBOUND`.
