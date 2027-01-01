# ACT-CLINEMM-ALM-05-C12 — W0 CUSTODY, RECONCILIATION, SOURCE CLOSURE

All facts below were observed in this session on the authorized repository
`/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm`. Nothing is
predicted, recalled from a predecessor document, or inferred.

## W0.1 Measured admission identity

| Fact | Observed value |
| --- | --- |
| ENTRY_HEAD | `b26479cf02f80dd520ccd29bc26e08e4c24fdffa` |
| ENTRY_TREE | `785cd97b107263abdc20eb98e21034144410f0d4` |
| Branch | `main` |
| `origin` | `git@github.com:s1onique/clinemm.git` (fetch + push) |
| `upstream` | `https://github.com/cline/cline.git` (fetch + push) |
| Tracked status at ENTRY | `git status --porcelain --untracked-files=all` = **0 lines** (no tracked dirt, no untracked) |
| HEAD subject | `evidence(alm05-c11): preserve raw execution evidence and D2 checkpoint` |

Predecessor checkpoint commit in this lineage: `58e3fe91b`
(`ALM-05 C11 W2b: record the exact R:Q06c owning-boundary residual`), whose
parent chain carries the C11 W2c/W2g/W2e/W2b/W2a/W4-LOCAL commits
(`f4ce36126`, `d9d29743b`, `299ce0819`, `5013bcc10`, `b347d40ec`,
`ccb794242`, `bb2bf02cb`, `499f7ade1`, `a5d93ce70`, `5e5731a06`).

Protected stashes observed **list-only, untouched** (no pop, no apply, no
inspection of contents):

- `cb839fdfc7e47df720c924c98b9ec6a744b0226d` — `stash@{0}` `On main: daf01-wip`
- `7e501263a5a52a1793458e4d273ab29f9622461d` — `stash@{1}`
  `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02`

Both identities match the ACT's protected-stash requirement exactly.

## W0.2 Lineage reconciliation — REWRITTEN, admitted by BYTE IDENTITY

The ACT named `30b6a8cd7` as the C11 pre-checkpoint commit whose identity was to
be *measured*. Measured facts:

- `git cat-file -t 30b6a8cd7` -> `commit` (the object exists);
- `git log --all --oneline | grep -c '^30b6a8c'` -> **0** (unreachable from every ref);
- `git merge-base --is-ancestor 30b6a8cd7 HEAD` -> **ANCESTOR_NO**;
- the four commits named in the committed C11 `TERMINAL-REPORT.md`
  (`2b8447245`, `a27c6fce0`, `f3b194c75`, `472295842`) are each **NOT_ANCESTOR**
  of HEAD.

The lineage is therefore **rewritten**. No historical evidence-only commit is
required to be an ancestor merely for its own sake; admission is by the byte
identity of the load-bearing files, measured directly with `git diff`.

`git diff --stat 30b6a8cd7 HEAD` over the ALM-05 load-bearing closure
(`tools/formal-verification`, `apps/vscode/src/sdk`,
`apps/vscode/webview-ui/src/components/chat/__tests__`,
`sdk/packages/agents/src/alm05.policy-refusal.test.ts`, `apps/vscode/elm`)
differs in **11 files, 2428 insertions / 62 deletions** — and **not one** of the
ALM-05 correspondence substance is among them:

- `verification/alm05.correspondence.manifest.ts` — **unchanged**
- `verification/alm05.correspondence.collectors.ts` — **unchanged**
- `verification/alm05.composed.driver.ts` — **unchanged**
- `verification/alm05.observation.producer.ts` — **unchanged**
- `status/alm05.composed.content.ts` — **unchanged**
- `status/alm05.composed.receipt.ts` — **unchanged**
- `status/alm05.correspondence.validator.ts` — **unchanged**
- model / oracle / Elm / frozen corpus — **unchanged** (see W0.3)

The 11 changed paths are the **foreign CTX-01 family** plus three shared
production files:

| Path | Delta | Assessment |
| --- | --- | --- |
| `apps/vscode/src/sdk/command-job-manager.ts` | +78 | reviewed below |
| `apps/vscode/src/sdk/workspace-toolchain-resolution.ts` | +390 | CTX-01/WTR workspace-toolchain resolution; not an ALM-05 corpus/formal input |
| `tools/formal-verification/status/selective-requalify.ts` | +84 | native CQ requalification surface; not an ALM-05 corpus/formal input |
| `ctx01c2.composed.campaign.ts`, `ctx01c2.composed.receipt.c7.test.ts`, `ctx01c6.segment-writer.test.ts`, `selective-requalify.ctx01c9{,.preflight}.test.ts`, three `ctx01...witness.test.ts` | new/edited | foreign CTX-01 family — conserved untouched |

**Bounded review of the one ALM-05-adjacent production delta**
(`command-job-manager.ts`, the R:Q06c job owner): every added hunk belongs to
`ACT-CLINEMM-WTR-01-C2` (F01/F04) and only (a) replaces
`this.experimentalSandboxWorkspaceRoots[0] ?? options.cwd` with
`selectWorkspaceToolchainWorkspace(this.experimentalSandboxWorkspaceRoots, spawnCwd)`
(F01 — the workspace that owns the launch), and (b) threads a
`releaseWorkspaceToolchainFacade` callback released **exactly once** at the
job's terminal ownership boundary (spawn failure, terminal exit, cancellation,
disposal), swallowing cleanup failure so it cannot alter exit classification
(F04). No ALM-05 job-identity, correlation, trusted-carrier or
disposition-before-dispatch semantics were altered.

Whole-repository `git diff --stat 30b6a8cd7 HEAD` = **157 files, 3645
insertions / 62 deletions** — the balance is the WTR/CTX-01 track plus evidence
documents, all conserved untouched.

## W0.3 Frozen baseline identities — re-read from actual files

| Artifact | Required | Observed |
| --- | --- | --- |
| `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | 196249 B, `bfe3fb99...6d477fad` | **196249 B**, `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` MATCH |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | `4a63b5c1...2b64eade` | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` MATCH |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | `fe8e8fd4...caceeba1` | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` MATCH |
| `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js` | `5097059d...9b412e1` | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1`, 81106 B; committed sidecar `.sha256` holds the same digest MATCH |
| `apps/vscode/elm/learn-decision-authority/src/Domain.elm` | `fe996ae5...d81920a7` | `fe996ae58e5d0713c41fd1eda51c158ebd9a4bd42e40c63ae18098aed81920a7` MATCH |

Exact paths were discovered from the incumbent registration, the corpus reader
and the historical manifests; no replacement was generated.

**Corpus schema-level count — RECORDED LIMITATION (inherited, not resolved).**
C11 could not reconstruct the ACT-declared `108 occurrences / 108 unique keys`
from the owning schema: the file is a JSON dict with 7 top-level keys and a
literal `occurrence` text tally of 88. C12 does **not** synthesize a count and
does not relabel the corpus; the byte digest agrees, the schema-level count
remains an open reconciliation residual. The frozen corpus was not admitted,
regenerated, relabelled or expanded in C12.

## W0.4 Predecessor committed-evidence verification

Verified from the **repository root** (the manifests hold repo-relative paths):

| Manifest | Result |
| --- | --- |
| `.factory/evidence/...-C11-.../SHA256SUMS` | **14 of 14 OK** |
| `.factory/evidence/...-C11-.../SHA256SUMS.c11-checkpoint` | **178 of 178 OK** |

`git ls-files` under the C11 evidence root = **179 tracked files**.
Both manifests verify byte-exact against the committed blobs; no historical
discrepancy was found and nothing in the C11 set was rewritten, relabelled or
retroactively promoted. C11's labels (`33 of 36 comparable, not validated`;
`R:Q06c`/`R:Q12`/`R:Q15` = `capture_insufficient`; `0 of 36 validated`) are
carried verbatim as history and not promoted.

## W0.5 Exempt / untracked inventory

`git status --porcelain --untracked-files=all` at ENTRY = **0 lines**.
Consequence: the C11-generated exempt artifacts (`observation-child.*`
exit/stdout/stderr logs, the generated `observation-binding.preload.ts`, oracle
C#/Python build products) are **not present in this checkout** — they lived in
transient invocation roots. There is therefore nothing to preserve and nothing
to delete, and **no C11 exempt file was removed by C12**. No source-like
untracked file exists to reconcile; no wholesale add or clean was performed.

## W0.6 Canonical ALM-05 closure inventory (62 tracked non-evidence paths)

Formal model / oracle / recipes / emitters / drivers
(`git ls-files | grep -iE 'alm05' | grep -v '^\.factory/evidence'` = 62 paths):

Under `tools/formal-verification/`:

- `verification/alm05.typed-policy-refusal.dfy`, `...oracle.dfy` (frozen)
- `verification/alm05.composed.campaign.ts` — native campaign registration
- `verification/alm05.composed.driver.ts` — five-phase driver
- `verification/alm05.adverse.controls.ts` — adverse-control roster
- `verification/alm05.correspondence.collectors.ts` — D/E/R/T emitters
- `verification/alm05.correspondence.manifest.ts` — frozen relation manifest
- `verification/alm05.correspondence.witness.ts` — correspondence witness
- `verification/alm05.observation.producer.ts` — observation producer
- `verification/alm05.mutation.roster.ts` — the original 14 mutant recipes
- `verification/alm05.oracle.runner.ts`, `alm05.model.summary.ts`
- `verification/alm05.source.closure.ts` — the canonical closure
- `verification/alm05.composed.driver.test.ts`
- `status/alm05.composed.content.ts` + `.test.ts` — strict content validator
- `status/alm05.composed.receipt.ts` + `.test.ts` — receipt reader/derivation
- `status/alm05.composed.collector.test.ts`
- `status/alm05.correspondence.validator.ts` + `.test.ts` — independent validator
- `status/alm05.correspondence.joined-run.ts`, `...conservation.ts`
- `status/alm05.correspondence.provenance.test.ts`
- `status/alm05.observation.producer.test.ts`
- `status/alm05.source.closure.test.ts`
- `status/alm05c10.e-q05.witness.test.ts`

Witnesses under `apps/vscode/src/sdk/__tests__/alm05*` (26 paths),
`apps/vscode/webview-ui/src/components/chat/__tests__/alm05*` (10 paths, incl.
the two `alm05c10.w2f.refused-command-row.*.json` emitted rows) and
`sdk/packages/agents/src/alm05.policy-refusal.test.ts` — present and
byte-identical to the C11 pre-checkpoint commit.

**One canonical closure.** `alm05.source.closure.ts` derives BOTH the collection
roster and the native-binding roster; C12 added no second closure and no second
canonical load-bearing derivation. Uniqueness and order-stability plus the
pinned toolchain inputs stay in that incumbent closure. New C12 owner witnesses,
emitters, drivers and validators are registered into that same closure with
their role.

## W0.7 Baseline focused tests (cwd = repository root, bun 1.4.4)

| Suite | Result |
| --- | --- |
| `tools/formal-verification/status/alm05.composed.content.test.ts` | 27 tests — **26 pass / 1 fail**, 29 expect |
| `.../alm05.composed.content.test.ts` + `.../alm05.composed.receipt.test.ts` | 66 tests — **64 pass / 2 fail**, 110 expect |
| `.../verification/alm05.composed.driver.test.ts` + `.../status/alm05.observation.producer.test.ts` | 13 tests — **13 pass / 0 fail**, 205 expect |

The synthetic-positive RED is **reproduced** and is incumbent (every run used
the repository root, so it is not a wrong-cwd artefact):

1. `ALM-05 C9 W5/R4b — content-derived receipt validation > POSITIVE (SYNTHETIC
   contract-shaped fixture): only the manifest-declared capture-insufficient
   cells refuse`
2. `ALM-05 composed receipt — SYNTHETIC positive fixture (NOT accepted evidence)
   > the SYNTHETIC fixture is structurally clean and is refused ONLY by the
   manifest-declared capture-insufficient cells`

The unresolved-cell classification is reproduced in the same run: all
`C9-P0-01` strictness controls pass, including
`a manifest-declared capture-insufficient cell (E:Q05) can never be accepted`
and `C9-P0-01(i)...(iv)` (2-of-36, foreign `R:Q99`, duplicate cell, unrelated
postcondition). Candidate causes carried for W1a (not yet proven): C11 recorded
that `evidenceFor().readText` and `provenanceFor().readBlobText` return `null`
for the synthetic fixture.

No baseline environmental failure was observed for these suites. Environmental
facts recorded for W2a: `~/.bun/bin/bun` = **1.4.4**; `/opt/homebrew/bin/node`
= **v26.0.0** (against the declared Node 22 pin); `dafny` resolves at
`/run/current-system/sw/bin/dafny` (version not yet measured); `z3` is **not on
PATH**.

## W0.8 Disposition of W0

W0 identity, frozen identities, predecessor verification, exempt inventory,
closure inventory and baseline reproduction are established:
PRODUCTION_DELTA = NONE, CORPUS_DELTA = NONE, MODEL_DELTA = NONE in W0.
`R:Q06c`/`R:Q12`/`R:Q15` remain `capture_insufficient`; the denominator is
unchanged at **22 Q keys/subkeys / 36 cells (D13 + E1 + R21 + T1)**.
