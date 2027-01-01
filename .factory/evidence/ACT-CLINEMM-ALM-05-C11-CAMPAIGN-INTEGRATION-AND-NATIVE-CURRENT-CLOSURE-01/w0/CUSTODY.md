# ACT-CLINEMM-ALM-05-C11 — W0 CUSTODY AND HISTORICAL RECONCILIATION

Designation: **PARTIAL / D2**. Not a D1 seal. Root UNATTESTED.
Evidence root: `.factory/evidence/ACT-CLINEMM-ALM-05-C11-CAMPAIGN-INTEGRATION-AND-NATIVE-CURRENT-CLOSURE-01/`

All facts below were read from the real checkout in this ACT session. Nothing is
reconstructed from report prose.

## 1. Authorized ENTRY identity (observed)

| Fact | Value |
| --- | --- |
| Repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` |
| Branch | `main` |
| Remote `origin` | `git@github.com:s1onique/clinemm.git` (fetch + push) |
| Remote `upstream` | `https://github.com/cline/cline.git` |
| ENTRY HEAD | `30ad81dbcd035c5cf9b2a1882c88131b933d898a` |
| ENTRY tree | `1640bdaaff5b12b91cb7d9f44a3b40956f7839ee` |
| ENTRY commit date | `2027-01-02 01:24:06 +0300` |
| ENTRY subject | `evidence(alm05-c10): truthful D2 terminal account …` |

### Full working-tree status (observed)

`git status --porcelain=v1 --untracked-files=all` returned **0 lines** — zero
tracked dirt **and** zero untracked entries. No C10-generated uncommitted path
survives in this checkout: the C10 raw W4/W5 outputs that C10 left untracked are
**absent** (see §4.1).

## 2. Protected stashes (conserved, untouched)

| Ref | Object ID | Subject |
| --- | --- | --- |
| `stash@{0}` | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` | `On main: daf01-wip` |
| `stash@{1}` | `7e501263a5a52a1793458e4d273ab29f9622461d` | `WIP on main: b2bf0c6c1 ACT-CLINEMM-DURABLE-JOB-OBSERVATION-01-CORRECTION-02: repair the cross-layer type dependency` |

Both match the ACT-declared protected IDs exactly. No stash operation was
performed in C11 (list-only).

## 3. Frozen invariant blobs (observed, all match the ACT contract)

| Subject | Path | Bytes | SHA-256 |
| --- | --- | --- | --- |
| Frozen corpus | `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json` | 196249 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` |
| Formal model | `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | — | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| Formal oracle | `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | — | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |
| Learn compiled asset | `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js` | 81106 | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` |
| Learn asset sidecar | `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js.sha256` | — | content equals the asset SHA-256 above |
| Elm Domain | `apps/vscode/elm/learn-decision-authority/src/Domain.elm` | — | `fe996ae58e5d0713c41fd1eda51c158ebd9a4bd42e40c63ae18098aed81920a7` |

Corpus blob identity is conserved across the rewrite: `b8c9d234ba77f4c76bbb28324e76777ab89ae1e3`
at both `HEAD` and C10 QUALIFYING `571d3807…`.

Corpus roster **residual**: the ledger JSON is a dict with **7 top-level keys**.
A literal `occurrence` count over the file text is **88**, not the ACT-declared
108, and this C11 pass did **not** establish an independent 108-unique-key
roster. The declared `108 occurrences / 108 unique keys` is therefore
**UNVERIFIED in C11** and is recorded as an open reconciliation residual. It must
be settled by the owning roster reader before any W5/W7 claim relies on it. No
corpus bytes were changed.

## 4. C10 historical evidence reconciliation

### 4.1 What exists in the checkout

`.factory/evidence/ACT-CLINEMM-ALM-05-C10-NATIVE-ACCEPTANCE-INTEGRITY-AND-CORRESPONDENCE-CLOSURE-01/`
contains exactly: `MANIFEST.md`, `SHA256SUMS.partial`, `TERMINAL-REPORT.md`,
`w0/` (2 files), `w1/` (7 files), `w2/` (7 files), `w3/` (1 file), `w7/` (1 file).

**Absent:** `w4/` and `w5/` do not exist in this checkout. The C10 raw formal
evidence (model/oracle verify, separate audits, oracle stdout/stderr/exit, the 14
per-ID mutant diagnostics/exits/hashes) and `w5/joined-run.json` are **not
recoverable** here. They were left untracked by C10 and are gone. Recorded as an
exact residual — no invented logs, exits or rows.

### 4.2 `SHA256SUMS.partial` verification (self-excluding, run from repo root)

`shasum -a 256 -c .factory/evidence/ACT-…-C10-…/SHA256SUMS.partial`

| Entry | Result |
| --- | --- |
| `MANIFEST.md` | OK |
| `TERMINAL-REPORT.md` | **FAILED** |
| `w0/ADMISSION.md` | OK |
| `w0/repro-c9-defects.ts` | OK |
| `w1/W1A-CONTENT-EXACTNESS.md` | OK |
| `w1/W1B-NATIVE-GATE.md` | OK |
| `w1/W1C-SOURCE-CLOSURE.md` | OK |
| `w1/content.c10.repaired.ts` | OK |
| `w7/make-partial-sums.ts` | OK |

8 of 9 entries verify against committed bytes. `TERMINAL-REPORT.md` does **not**
match its recorded digest
`b4d4eff557e5451cd0726a5410d8dd1ef03d00c8da0a0d65196f35c012497272`.
Cause: the lineage was rewritten after that checksum was recorded — the diff
`571d3807… → HEAD` over the C10 evidence root touches **exactly one file**,
`TERMINAL-REPORT.md` (+66 / −76 lines). The C10 terminal report was therefore
edited after `SHA256SUMS.partial` was written and the checksum file was never
regenerated. The original report, manifest and checksums are **conserved
byte-for-byte and not edited by C11**. The honest old `NOT RUN` values remain.

Consequence recorded honestly: the C10 sealed checksum set is **internally
inconsistent** at `TERMINAL-REPORT.md`. C11 does not repair it — re-sealing
would rewrite C10 history.

### 4.3 Anchors and ancestry

All four historical anchors exist as commit objects:

| Anchor | Tree | Relation to ENTRY HEAD |
| --- | --- | --- |
| C10 ENTRY `d4371591ef2e4520323c77701d55bec0fde6cfe1` | `4cc65e1798b8c39e618b9089cad412aa7a1b0ccc` (matches contract) | **NOT ancestor** |
| C10 QUALIFYING `571d3807eca298ec1658b4292c9eda2f8fe50edf` | `5c08af8791b3a51d9a565c00698ee67ae1fa6e45` (matches contract) | **NOT ancestor** |
| C10 FINAL `19350fda64d6ca6ea12e95fd235bb3eba3b76f3a` | `d24067f4b6b9ae0b954252a36cdb3c6ea8421b7f` (**now observed**) | **NOT ancestor** |
| C10 merge-base `179a631dc162f7e0a0c0af7399abc0b0a71fc2ca` | — | exists |

`git merge-base` of `571d3807…` and `HEAD` is
`8138e6581191428e89ed922c57b0f27e30b6a923`; the same merge-base holds for
`19350fda…` and `HEAD`. The lineage was rewritten again between C10 and C11
ENTRY: `8138e658…..HEAD` is **40 commits**.

### 4.4 Admitted lineage proof by blob equivalence (not chronology)

The rewrite is **admitted** for the ALM-05 load-bearing surface because the blob
sets are identical. Exact comparison used:

```
diff <(git ls-tree -r 571d3807… -- tools/formal-verification \
        apps/vscode/src/sdk/__tests__ .factory/evidence/ACT-…-C10-… \
        | grep -iE 'alm05|C10-NATIVE') \
     <(git ls-tree -r HEAD -- <same paths> | grep -iE 'alm05|C10-NATIVE')
```

Result: **exactly one differing line** — `TERMINAL-REPORT.md` blob
`a8eeb7d5a1d2d97b5d7351a4d76bafbc5d502fcc` →
`e6ad2fe23587c76a815ea5b450523cb7251a3bcb`. Every other ALM-05 qualification
source, witness, fixture and formal artifact is **byte-identical** between C10
QUALIFYING and C11 ENTRY. C10's delivered ALM-05 source state is therefore intact;
what changed is the surrounding lineage plus one evidence document.

The 14259-line gap between C10 FINAL and HEAD is a **different track** integrated
by the rewrite, not ALM-05 work:

- `apps/vscode/src/sdk/workspace-toolchain-resolution.ts` (+1074),
  `trusted-toolchain-configuration.ts`, `command-job-manager.ts` (+105), the WTR
  witness/measure tests — the **WTR track**;
- `tools/formal-verification/status/opd02c10.*`, `opd03c8.*`,
  `composed-proof-family.ts` (+160/−1) and `status/registrations.ts` (+76) —
  **foreign OPD families** (added by `a6641e6c1` OPD-02-C10 and `4b8247859`
  OPD-03-C8).

Conservation obligation accepted: C11 must **not** modify the WTR track or the
foreign OPD families. Any C11 edit to `registrations.ts` /
`composed-proof-family.ts` is permitted only at the indispensable ALM-05
integration seam.

## 5. C10 terminal-state facts carried forward (historical, not C11 qualification)

- C10 joined result: refused — 36 required, 29 declared comparable (**not**
  validated), 30 observed, 6 missing, 7 capture-insufficient, **zero** validated
  semantic/structural cells.
- No accepted receipt, no accepted index entry, no `CURRENT`.
- C10 host receipts `executable-evidence:cmd_mydk0mxm1ld70roo` and
  `executable-evidence:cmd_mydk2s6d3o923tfn` were reported *after* the C10
  documents were written; they are **not** C11 receipts and are not cited as such.
- C10's local Dafny 4.11.0 run (33/0 model, 1/0 oracle, 13 rows, 14 intended
  kills) is **historical**. Its raw artifacts are absent (§4.1). It is not renewed
  native qualification and does not discharge W4 in C11.

## 6. Disposition of paths (explicit)

| Path | Classification | Disposition |
| --- | --- | --- |
| C10 `MANIFEST.md`, `SHA256SUMS.partial`, `TERMINAL-REPORT.md` | preserved predecessor evidence | untouched, conserved byte-for-byte |
| C10 `w0/`, `w1/`, `w2/`, `w3/`, `w7/` committed members | preserved predecessor evidence | untouched |
| C10 `w4/`, `w5/` | **missing** | exact residual; not fabricated |
| C11 `w0/CUSTODY.md` | C11-owned durable evidence | staged explicitly by path |
| C10 untracked probe roots (`w0/probe-witness-root*`) | generated, exempt | absent from checkout; nothing removed by C11 |

No `git clean`, no unrelated staging, no blanket staging, no hook bypass.
