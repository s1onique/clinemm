# W1 — frozen logical transaction + RED/reuse baseline

## Frozen contract (one operation, one document, one admitted proposal)

- **Subject** — authoritative workspace/document identity (URI) + a within-process
  **incarnation** (`documentIncarnation`) distinguishing close/reopen/rename/replace
  and same-URI/same-version different documents. A model-supplied identity is
  never an authority grant.
- **Baseline** — the ACTUAL observable editor-buffer version (`TextDocument.version`)
  plus a content digest for the no-op distinction. The disk revision is a
  separate concern and is NOT treated as a buffer version.
- **Proposal** — validated bounded text edits (0-based line/character ranges),
  single-document, host-owned limits (`REVISION_CONDITIONAL_LIMITS`: maxEdits 256,
  maxNewTextCharsPerEdit 1,000,000, maxTotalNewTextChars 2,000,000), overlap
  refusal. A no-op identity edit is a valid proposal (classified `no_op`).
- **Authorization** — composes incumbent write-scope / approval authority
  (`authority.admitted`). Admission-time checks are all performed before effect.
- **Conditional effect** — the original expected revision must still govern the
  effect; the adapter re-reads live version+incarnation in the SAME synchronous
  turn before dispatch; the host's receiving-side guard rejects when the model
  version moved by apply time.
- **Result** — admitted-proposal vs actual host effect separated; outcomes:
  committed, no_op, rejected_stale, rejected_refused, rejected_unknown,
  cancelled, indeterminate, unavailable. No success based solely on acceptance;
  a boolean failure is NOT automatically labelled stale.
- **Lifecycle** — exactly one dispatch; no blind retry/rebase after
  stale/indeterminate. Pre-dispatch cancellation distinct from in-flight.
  Late cancellation does not erase a demonstrated commit.
- **Persistence** — editor-buffer mutation only. No implicit save, no disk write,
  no assertion that buffer and filesystem agree.

## W1 baseline (RED / reuse)

- Source-disclosed distinction: `sdk/packages/core/src/extensions/tools/executors/editor.ts`
  performs an ordinary disk mutation via `fs.writeFile` AFTER a preflight
  `verifyRequestedSourceRevision` (subject+content digest). `source-revision.ts`
  explicitly disclaims atomic compare-and-swap. `editor-mutation-scope.ts`
  enforces a path-classification refusal only (no version-conditional transaction).
- This is a structural (source) observation, not an executed concurrency witness.
  The missing stronger capability is an admission gap, not a violated HAA-03 claim.
- W4 witness `apps/vscode/src/sdk/revision-conditional-editor-mutation.test.ts`
  drives the REAL adapter against a fixture modelling the installed-host guard:
  current-revision commit-once, delayed stale, last-boundary guard rejection,
  incarnation mismatch, scope denial + invalid range, no-op, cancel, ambiguous
  ack, boolean-failure-not-stale, duplicate, precedence, bounding (12/12 pass).
