# ACT-CLINEMM-HAA-03-03 — Implementation Contract

## 1. The representation

An opaque, versioned source-revision assertion:

```
cline-source-revision:1:<subjectDigest>:<contentDigest>
```

- `subjectDigest` = SHA-256 of `"cline-source-subject:1\n" + resolvedAbsolutePath`
  — the DECLARED SOURCE SCOPE (the resolved path under the incumbent authorized
  path handling), digested so **no private absolute path is exposed**.
- `contentDigest` = SHA-256 of the file's **exact RAW BYTES** — NOT of the
  decoded, normalized or line-numbered text the model saw.

`parseSourceRevision` accepts ONLY that exact grammar (4 colon-separated fields,
scheme, version, two 64-char lowercase hex digests). Nothing is coerced,
repaired or guessed.

## 2. Supported source scope (declared, narrow)

IN SCOPE — the assertion is minted / enforced only for:

- a single **existing regular text file** (`fs.stat(...).isFile()`);
- a **complete** read observation: no requested line range, no per-read line
  cap (`MAX_READ_LINES`), no character cap (`MAX_READ_OUTPUT_CHARS`), no
  truncated line (`MAX_LINE_CHARS`), no bounded scan (`MAX_UNRANGED_LINE_SCAN`);
- the default supported text encoding (`utf-8`); raw bytes are hashed
  independently of decoding, so the byte identity holds whatever the configured
  `BufferEncoding` decodes to;
- the selected SDK **replacement** operation (`old_text` → `new_text`) on an
  existing file.

EXPLICITLY OUT OF SCOPE (refused with `revision_unsupported_scope` when a
revision is supplied; the legacy route is unchanged when it is absent):

- insertion (`insert_line`), file creation, `apply_patch`, terminal, alternate
  editors, multi-file transactions, unsaved editor buffers, ALS semantic spans;
- partial / ranged / truncated / capped / cached (`cline://`) / image reads;
- non-regular destinations (directory, FIFO, device) → `revision_unavailable`.

## 3. Read-side flow (producer)

`createFileReadExecutor` (file-read.ts):

1. `createReadStream(resolvedPath)` → pass-through `Transform` that
   `hash.update(chunk)` on every raw chunk → `setEncoding(encoding)` →
   `readTextWindow`.
2. `readTextWindow` now returns `{ text, complete }`. `complete` is true only
   when the whole file was observed.
3. The assertion is reported ONLY when `complete === true` AND a reporter is
   installed on the context metadata. Delivery is best-effort (a throwing
   reporter never fails the read).
4. The `cline://` cache branch returns `cached.text` and **never** mints an
   assertion.

`createReadFilesTool` (definitions.ts) installs the reporter via the additive
`withSourceRevisionReporter(...)` channel (same pattern as the incumbent
`withObservationReporter`), and attaches `sourceRevision` to the result
envelope only when the executor reported one. The envelope is JSON-serialized
to the provider exactly as the incumbent `observation` / `result` fields are;
the model-visible `result` text is UNCHANGED.
## 4. Edit-side precondition (guard)

`EditFileInputSchema` (schemas.ts) gains one optional field:

```ts
expected_revision: z.string().optional()   // NOT null-coerced
```

- `undefined` (absent) → incumbent legacy operation, NO revision-qualified claim.
- anything else (including `null`, `""`, a number) → an OBLIGATION that must
  parse and verify, or the operation is REFUSED. It is never treated as absent.

`runEditorOperation` (editor.ts) resolves the requested assertion BEFORE any
operation is chosen:

| situation | outcome |
| --- | --- |
| absent | incumbent legacy route unchanged |
| present, unparseable | `SourceRevisionPreconditionError` / category `revision_invalid_assertion` |
| present + `insert_line` | `revision_unsupported_scope` (insert) |
| present + file missing | `revision_unsupported_scope` (create) |
| present + destination not a regular file | `revision_unavailable` |
| subject digest differs | `revision_mismatch` |
| content digest differs | `revision_mismatch` |
| both digests match | incumbent preimage check runs as before |

`replaceInFile` performs ONE read in the guarded branch:

```ts
const rawBytes = await fs.readFile(filePath);
verifyRequestedSourceRevision(filePath, rawBytes, expectedRevision); // before any write
content = rawBytes.toString(encoding);                                // same decoding as fs.readFile(path, encoding)
```

So the validated source IS the decoded content the occurrence count and the
replacement are computed from (`content`), and the assertion is verified against
the raw bytes of that same buffer. Legacy (no assertion) keeps
`fs.readFile(filePath, encoding)` verbatim.

`SourceRevisionPreconditionError extends EditOperationError`, so
`classifyEditFailure` reports its category structurally (never by prose
matching) and existing failure observation/reporting keeps working. The four
new categories were added to `ModelBehaviorTraceEditFailureCategory`
(`@cline/shared`) and to the vscode closed vocabulary
(`MBT_STRING_FACT_VOCABULARIES.failureCategory`), and are mapped to the
`rejected` application outcome in `createEditorExecutor`.

## 5. Input-carrier correspondence (observed scope)

- The field travels on the raw tool argument object; `createEditorTool`
  validates with `validateWithZod(EditFileInputSchema, input)` and passes the
  `validatedInput` to the executor unchanged (RP07 asserts the executor
  receives the identical string, and that the omitted field is absent).
- `tool.inputSchema` (JSON schema sent to the model) advertises
  `expected_revision`.
- The VS Code approval argument identity (`mintApprovalRequestId` /
  `approvalRequestIdentityMatches`, `apps/vscode/src/sdk/approval-request-identity.ts`)
  is computed from the incumbent raw argument object, so a supplied
  `expected_revision` is automatically part of the approved argument object;
  the full HAA-01 composed occurrence-bound approval → dispatch route was NOT
  re-exercised in this ACT (see qualification.json).

## 6. Explicit non-guarantees

- **No external-writer atomicity.** The guard verifies the source immediately
  before `await fs.writeFile(...)`. The selected writer is an ordinary
  asynchronous filesystem write; no compare-and-swap, no locking, no durable
  transaction semantics. `EXTERNAL_WRITER_ATOMICITY=NOT_ESTABLISHED`.
- **No model-attention or seen-source attestation.** A revision token is a
  content/subject assertion, not a credential, not approval, not proof the model
  read or attended to the content, not proof of read-span completeness.
- **No persistent anchors / token service / registry**; nothing is retained
  beyond the string. Actual provenance across resumes or compaction remains
  for a later correspondence slice.
- **No global strict mode.** Revision-aware editing is opt-in per call; a later
  operator decision is required to require it by default.
- Legacy callers that omit the field receive NO revision-qualified guarantee.
- A revision-aware refusal is NOT a success, NOT an instruction to retry
  silently, and NOT proof of any effect: it returns before any write.
- The assertion refuses BEFORE the preimage check; a matching revision still
  requires the incumbent exact, unique `old_text` preimage.

