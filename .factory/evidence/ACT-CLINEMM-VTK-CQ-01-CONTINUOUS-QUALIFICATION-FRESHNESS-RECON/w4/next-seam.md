# W4 — convergence decision and next seam

## 1. Is there a single registration index to extend?

**Yes, for the gate population.** `tools/formal-verification/gate/kernels.ts` already holds
`OVERLAYS` (5), `KERNELS` (7), and the 6 target specs. It carries id, symbol, proof lemma, overlay
path, frozen-contract path and production source(s). CQ-02 must EXTEND this table — not add a second
registry. The only missing field family is the **receipt digest extraction** (which the probe does
today from `baseReceipt` output).

Non-gate subjects (VTK-10-02, and the unregistered families) have no index: they carry an evidence
`MANIFEST.txt` or nothing. Minimum missing record: one entry per subject with
`{subjectId, scope, receiptPath, receiptKind, requiredScope, receiptSubjectToken, inputPaths|manifestSectionBases,
toolIdentities, dependencyClosure, dependencies[], requalificationEntry}` — exactly the
`freshnessBinding` shape this ACT proved (`w1/qualification-subjects.census.json`).

## 2. Canonical identity / completeness mechanism

- Subject identity: commit + `git rev-parse <ref>^{tree}` (and `subject-tree.ts` filtered OID when
  evidence outputs must be excluded).
- Fingerprint inputs: repo-relative path + sha256 + type, whole-file; `fingerprintAlgorithm =
  sha256-whole-file-v1` bound into the receipt.
- Completeness: **COMPLETE_WHOLE_FILE** when derived from a receipt/manifest (the probe's only
  CURRENT-eligible closure); conservative fallback **whole-receipt** (bind every path the receipt
  records for the whole gate run) when per-kernel scoping is not provable; `UNKNOWN` otherwise.
- Non-committed artifacts are their own input class (`INPUT_NOT_COMMIT_BOUND`) and never yield CURRENT.

## 3. Discovering affected subjects without scanning prose

The status probe IS the discovery mechanism: it reads registration + receipts only (no Markdown
parsing except the structured `MANIFEST.txt`), returns typed reasons and `changedInputs`, and derates
dependents through registered edges. A subject that cannot be bound is reported UNKNOWN, not skipped.

## 4. Historical receipts and current applicability coexisting

Historical records stay byte-identical (this ACT mutated none). Applicability is a **derived
observation** (`w3/inventory.json`, schema `cq01-freshness-observation-v1`) naming the evaluated
`evaluatedHead`/`evaluatedTree`, the receipt sha256 it consumed, and typed reasons. A new receipt is
only created by a successful requalification against the exact new subject.

## 5. Deterministic invocation authority for future requalification

`tools/formal-verification/qualify.sh` with `--kernel <kernelId>` / `--target <targetId>` (plus
`--adversarial`) — already scoped, already receipt-emitting (`RECEIPT_OUT`, `VTK09_RECEIPT_OUT`, …).
Each census entry records its `requalificationEntry` verbatim. Unresolved subjects remain visible via
their UNKNOWN status + typed reason (no silent drops).

## 6. Integration seams evaluated (NOT activated)

1. **Local standalone / Factory admission+settlement** — cheapest, safest first seam: run the read-only
   probe as a development check. Recommended as the CQ-02 surface.
2. **CI freshness check** — must NOT be a coarse path filter as sole correctness authority (a workflow
   skipped by `paths:` can leave required checks pending). Any later CI integration must inspect the
   repository's existing workflows/branch-protection contract first; out of scope here.
3. **Generated VTK assurance inventory** — derive from the same status authority; no manually
   synchronised parallel board.

## 7. Recommended next ACT — CQ-02

**Title:** `ACT-CLINEMM-VTK-CQ-02 — Qualification freshness status computation over incumbent
registration and receipts`.

**Exact missing authority:** an authorised, repository-owned development-time status entry point
(read-only) plus the minimal registration record above; and operator authority to add it as an optional
local check (NOT a default gate, NOT CI).

**Files / seam (known):**
- new read-only status entry (e.g. `tools/formal-verification/status/freshness-status.ts`) reusing
  `gate/kernels.ts` rosters + `baseReceipt` receipts + `VTK09_BIND` + evidence `MANIFEST.txt`,
  `factory/scripts/subject-tree.ts`, and the AFV hashing helpers;
- registration record derived from `w1/qualification-subjects.census.json` (extended to the remaining
  12 subjects — start with `vtk-target.vtk-09-publication-fencing`, whose `VTK09_BIND` surface is the
  richest existing per-file binding);
- receipt schema delta (§1 of w2) applied inside `baseReceipt` output only.

**Required executable behaviour:** reproduce this ACT's Q01–Q10 discriminations against REAL
repository receipts for ALL registered subjects (not 8), report per-subject status + changed/missing
inputs + typed reasons + action, deterministic and read-only, exit non-zero when any *probe-covered*
subject is not CURRENT ONLY if an operator opts in.

**Explicit non-goals:** no automatic requalification loop, no scheduler, no CI activation, no proof
repair, no specification change, no production source change, no runtime authority, no repinning, no
promotion of UNKNOWN/partial entries to qualified kernels, no second registry, no parallel board.
