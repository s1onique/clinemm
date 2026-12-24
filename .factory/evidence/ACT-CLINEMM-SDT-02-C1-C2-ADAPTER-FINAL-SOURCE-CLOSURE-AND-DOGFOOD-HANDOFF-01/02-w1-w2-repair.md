# 02 — W1/W2 bounded repair (R1, R2, R3)

Source delta (production):
`apps/vscode/src/sdk/revision-conditional-editor-mutation.ts`,
`apps/vscode/src/sdk/revision-conditional-editor-mutation-vscode-host.ts`.

## W1 (R1) — immutable proposal identity bound to lifecycle

* `freezeRevisionConditionalPlan(edits)` — deep per-edit copy taken BEFORE any `await`;
  the frozen plan is what is validated, what the plan fact is computed from, and what is
  passed to `host.applyEdits` (a caller mutating its own array/objects can no longer change
  the operation).
* `planIdentityKey(edits)` — canonical, length-prefixed, unambiguous encoding
  (`sdt02c1c2.plan.v1` + `n<count>` + per edit `e<sl>:<sc>:<el>:<ec>:t<len>:<text>`), hashed
  with SHA-256 only to bound registry retention. Collision assumption recorded in source:
  identity is plain hex-string equality; no cryptographic uniqueness is claimed.
  Over-cap plans return `{key:"unbounded", bounded:false}` without hashing content.
* `baselineIdentityKey` — `JSON.stringify([uri, incarnation, version])`; the predecessor
  `uri|incarnation|version` concatenation is gone (a `|` in a URI could collide two subjects).
* `registry.reserve(operationId, baseline, plan)` now binds baseline **and** plan identity:
  a different plan for the same id is `identity_conflict` (refusal
  `operation_identity_reused`) whether the original operation is pending, terminal,
  rejected, indeterminate or cancelled; an unbounded plan identity always conflicts
  (fail-closed). Exact same immutable operation replays its own correlated result under the
  existing qualified lifetime. Capacity still fails closed; no eviction; no new identity minted.
* Scope of identity ownership stated at the consumer boundary: process-local lifetime of the
  operation registry; no restart-wide exactly-once semantics.

## W2-A (R2) — local refusal vs receiving-side guard vs acknowledgement

Named, separated observations now carried end-to-end:

| Observation | Where |
| --- | --- |
| adapter reservation / dispatch slot | `registry.reserve` + `consumeDispatch` → `result.dispatched` |
| host LOCAL pre-native check | new `localRefusal: "none" | "stale_before_native" | "subject_changed"` |
| actual native invocation | new `nativeInvoked: "invoked" | "not_invoked" | "unknown"` |
| receiving-side guard rejection | `receivingGuardRejected` — only positively established by a host contract |
| correlated acknowledgement | `acknowledgement` (`accepted`/`rejected`/`ambiguous`/`none`) |
| later readback | `laterReadback` — separate, explicitly non-causal |

The concrete binding now returns `{acknowledgement:"rejected", localRefusal:
"stale_before_native"|"subject_changed", nativeInvoked:false}` for its own pre-native refusal
(native call never made), and `{acknowledgement, nativeInvoked:true}` after the native
`TextEditor.edit` call; a bare `false` still surfaces `rejected_unknown` (cause not
established) and a later version movement never supplies the cause. A host that cannot
observe invocation yields `nativeInvoked: "unknown"` — a consumed adapter slot is never
promoted to a native dispatch.

## W2-B (R3) — exact LF/CRLF plan change facts

* `RevisionConditionalDocumentSnapshot.eol: "lf" | "crlf" | "unsupported"` — observed host
  fact (`document.eol === 1/2`, else `unsupported`), bound to the frozen snapshot only (never
  inferred from late readback or a model string).
* `splitByEol` splits the frozen text by the EXACT host EOL and refuses an EOL-inconsistent
  text (`unknown`).
* `normalizeInsertedText` mirrors the installed host
  `replace(/\r\n|\r|\n/g, eol)` — the replacement semantics the fact is computed under.
* `computePlannedResultLines(baselineText, eol, edits)` → `string[] | undefined`,
  `planChangeFact(...) → "proven_no_change" | "proven_change" | "unknown"`,
  `isPlanNoOp(text, edits, eol = "lf")` keeps the boolean view returning `undefined` when
  unestablished.
* New outcome `accepted_change_unknown`: a confirmed host acceptance with an unestablished
  plan fact is never a proved changing effect; `committed` now requires `proven_change` and
  `no_op` requires `proven_no_change`.
* Multi-edit ordering, UTF-16 ranges, overlap/equal-start refusal, caps and no-save are
  unchanged.
