# ACT-CLINEMM-HAA-03-03 — Revision-Precondition Implementation

Terminal disposition: **D1 HAA03_03_REVISION_PRECONDITION_SOURCE_QUALIFIED**.

Classification: NEW_CORRECTNESS_CAPABILITY (not a causally proven repair).
ENTRY_HEAD `26e4e4be06d77b2afd797b95c4e4127eb74ccb8f` /
ENTRY_TREE `1ecf41fed97b0640d3377722bc8f2793273c75c3`; origin
`git@github.com:s1onique/clinemm.git`; branch `main`.
SUBJECT_HEAD `f9f889e9e51936e7f337467e6280f6f8afa2c465` /
SUBJECT_TREE `deae313eceeba7865d2ee1117cb31d39285c3604`
(`ACT-CLINEMM-HAA-03-03: implement scoped editor revision precondition`).

## 1. Observed capability (what was actually delivered)

A narrow, explicitly requested **source-revision precondition** on the
ordinary existing-file replacement route:

- **Read producer** — `createFileReadExecutor` hashes the RAW BYTES while
  streaming and mints an opaque, versioned assertion
  `cline-source-revision:1:<subjectDigest>:<contentDigest>` ONLY from a
  COMPLETE observation of a regular text file. `createReadFilesTool` attaches
  it as `ToolOperationResult.sourceRevision` on the additive channel. The
  model-visible text is unchanged.
- **Edit input** — `EditFileInputSchema` gains one optional
  `expected_revision` (advertised in the model-facing JSON schema, NOT
  null-coerced). `createEditorTool` conserves it verbatim to the executor; the
  approval argument identity is computed over the incumbent raw argument object,
  so a supplied value is part of the approved argument.
- **Guard** — `createEditorExecutor → runEditorOperation → replaceInFile`
  resolves the requested assertion BEFORE choosing the operation, refuses
  invalid / unsupported / non-regular destinations, and in the guarded
  replacement verifies the subject and content digest against the SAME raw
  buffer whose decoding produced the replacement plan, BEFORE any write.
  Refusals are typed (`SourceRevisionPreconditionError`, categories
  `revision_invalid_assertion`, `revision_mismatch`,
  `revision_unsupported_scope`, `revision_unavailable`) with no silent
  fallback and no silent rebase.
- **Legacy route** — omitting `expected_revision` keeps the incumbent behavior
  byte-for-byte and receives NO revision-qualified claim.

## 2. Supported scope (declared, narrow)

IN: a single existing regular text file; a complete ordinary read observation
(no range, no line cap, no character cap, no truncated line, no bounded scan);
raw-byte identity under the default supported utf-8 decoding; the selected SDK
replacement (`old_text` → `new_text`) on an existing file.

OUT (refused when a revision is supplied; legacy behavior when absent): insert,
create, `apply_patch`, terminal, alternate editors, multi-file transactions,
unsaved editor buffers, ALS semantic spans, partial/truncated/cached/image
observations, non-regular destinations.

## 3. Limitations (not claimed)

- External-writer atomicity: **NOT_ESTABLISHED**. The check runs immediately
  before the incumbent asynchronous `fs.writeFile`; no CAS, no locking, no
  durable transaction.
- Model attention / seen-source attestation: **NOT_ESTABLISHED**. A revision is
  a content/subject assertion, not a credential, approval or proof of reading.
- Compaction / resume provenance, durable effects: **NOT_ESTABLISHED**.
- End-to-end occurrence-bound approval → dispatch (HAA-01 composed route):
  **source-mapped only, NOT re-executed** in this ACT.
- Live qualification / formal verification / VSIX / push: **NOT_EXECUTED /
  NOT_PERFORMED**.
- No persistent anchor dictionary, token service, registry, or global strict
  mode; requiring revision-aware editing by default is a separate later
  operator decision.

## 4. Evidence highlights

- `implementation-contract.md` — representation, flow, validation semantics,
  non-guarantees.
- `witness-matrix.json` — RP01–RP10 with exact tests, routes, observations and
  exit 0. Every row is REAL_ORDINARY_PRODUCTION_BOUND (or INCUMBENT_REUSED) on
  disposable `mkdtemp` fixtures; the fixture is read back from disk.
- `artifact-freshness.md` — source-direct runner resolution + SDK-AFV-01 gate.
- `qualification.json` — subject, gates, independent scope report, disposition.
- `raw/` — actual receipts (identity, freshness, tests, hygiene, typecheck,
  coordinator, subject correspondence).
- `SHA256SUMS` — every regular file in this root except itself, sorted,
  relative paths.

## 5. Parent obligations

- P1 carried forward from HAA-03-02 — **DONE**: the synthetic Q06 test-local
  predicate and its two tests were removed from
  `editor.revision-integrity.haa0302.test.ts` (Q01/Q05 retained) and replaced
  by the production-bound RP01–RP10 witnesses. The historical HAA-03-02
  dossier is unchanged.
- Corrections during this ACT (both pre-commit): an over-broad RP10 legacy-claim
  assertion (matched the temp-dir prefix); a wrong import of
  `ToolSourceRevisionFact` caught by the extension typecheck. Both re-verified.

## 6. Next slice

**HAA-03-04** — composed read-observation → real occurrence-bound admission →
validated editor dispatch → observed result correspondence. HAA-03-03 supports
it: the production seam exists and is exercised; what remains is the composed
route execution, not a missing boundary.
