# ALM-05 C9 W0c — preserved C8 D2 checkpoint binding

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Date: 2027-01-01
Checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` (only)
Disposition of this document: evidence-only checkpoint; **no retroactive C8 D1**.

## 1. Actual observed C8 custody state (pre-existing curated checkpoint)

Observed on the admitted checkout at HEAD
`179a631dc162f7e0a0c0af7399abc0b0a71fc2ca` (tree
`68935b244ba233224a6f64b6aeb2ac8093e6f38f`, branch `main`):

| Observation | Result |
| --- | --- |
| `git status --short \| wc -l` (whole repository) | `0` |
| `git status --porcelain --ignored` inside the C8 evidence root | empty (no untracked, no ignored residue) |
| C8 evidence root tracked file count (`git ls-files`) | `80` |
| `w5/NATIVE-CURRENT-BLOCKED.md` present | **no** — the C8 blocker report exists as `w5/NATIVE-TOOLCHAIN.md` (tracked) |
| `w5/oracle-build/` generated tree present | **no** — `find` for `*oracle-build*` returns nothing |
| `find` for `NATIVE-CURRENT-BLOCKED.md` in the C8 root | nothing |

Conclusion: the C8 root was **already curated by the operator** into committed
tracked state at the admitted HEAD. The previously reported untracked
`w5/NATIVE-CURRENT-BLOCKED.md` and the generated `w5/oracle-build/` tree are no
longer present as untracked work, and the working tree is clean. No staging,
removal or rewrite of C8 output was performed by C9 — nothing needed to be
removed and no historical artifact was mutated.

Because the C8 evidence is already committed, the bounded evidence-only commit
for this item stages **only** the C9-side binding artifacts listed in §3.

## 2. C8 D2 disposition (preserved, not upgraded)

- C8 root D2 remains **UNATTESTED**; C9 makes **no** retroactive C8 D1 claim.
- Preserved source results (to be re-bound and renewed on the C9 subject):
  replay duplicate-row RED + bounded repair + 9/9 GREEN with one-change
  ablation; formal model verify 33/0, oracle 1/0; two separate audits with zero
  findings; original 14 intended mutants; 13 oracle D rows; ALM-05 roster
  17 files / 68 tests; ALM-03+04 15 files / 113 tests GREEN.
- **Explicit C9 supersession of the C8 acceptance interpretation:** the C8
  joined run reported 36 comparable cells with `reasons=[]`
  (`w3/joined-correspondence-run.json`, `w3/JOINED-CORRESPONDENCE-RUN.md`).
  As independently reproduced in C8 review, that aggregate was accepted by a
  collector/validator that silently tolerated a foreign `D` row and a stale
  R/T producer digest. The 36 cells (D13/E1/R21/T1) are **not** 36 D/E semantic
  comparisons, and the C8 acceptance report is **insufficient** and **not** a
  basis for native `CURRENT`. See `ATTESTATION-RESIDUAL.md` in this directory
  for the exact description of the reproduced defects (R1 scope).
- C8 native target `alm05.typed-policy-refusal` remained `PARTIAL`
  (`ACQUIRE_EVIDENCE`, readiness `NOT_ESTABLISHED`). That status is preserved as
  historical fact and is not inherited as readiness.

## 3. Manifest binding created by C9

`C8-EVIDENCE-BLOBS.sha256` (80 rows, one per tracked C8 evidence blob) binds the
C8 evidence bytes as committed at HEAD `179a631dc`. Each digest was computed
from the committed Git blob (`git cat-file blob HEAD:<path>`) with
`shasum -a 256`, not from the working tree, so the binding is to committed
history rather than to mutable files. Paths are recorded relative to the C8
evidence root.

Verification performed: the file has exactly 80 rows, and the first rows read
back as `w0/ADMISSION.md`, `w0/CHECKPOINT-C7-D2.md`,
`w1/R1-REPLAY-IDEMPOTENCE.md` — matching `git ls-files` for the C8 root.

Historical C8 host receipts `executable-evidence:cmd_myddwq9gne0z3lk4` and
`executable-evidence:cmd_myddz0cff3ckipbt` remain bound to the C8 subject; they
are **not** cited as C9 final receipts and must be renewed on the actual C9
qualifying subject.

## 4. Protected state conserved

- Protected stashes preserved and untouched: `stash@{0}` `daf01-wip`,
  `stash@{1}` `WIP on main: b2bf0c6c1`.
- Frozen corpus `.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json`
  = 196249 bytes, SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`.
- Model `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy`
  SHA-256 `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade`.
- Oracle `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy`
  SHA-256 `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1`.
- Compiled Elm Learn asset `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js`
  SHA-256 `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1`,
  matching the repository sidecar `learn-decision-authority.js.sha256`.

## 5. Status of this item

Settlement criterion: C8 root w5 blocker report preserved in a bounded
evidence-only commit (or verified pre-existing curated checkpoint) with manifest
binding; generated oracle build tree excluded; no retroactive D1.

Observed: pre-existing curated checkpoint verified (§1), blocker report
preserved as tracked `w5/NATIVE-TOOLCHAIN.md`, generated oracle build tree
absent, manifest binding produced from committed blobs (§3), no retroactive D1
(§2).
