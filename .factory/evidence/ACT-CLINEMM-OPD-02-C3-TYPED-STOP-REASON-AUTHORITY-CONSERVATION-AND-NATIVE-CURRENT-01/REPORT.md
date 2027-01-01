# ACT-CLINEMM-OPD-02-C3-TYPED-STOP-REASON-AUTHORITY-CONSERVATION-AND-NATIVE-CURRENT-01

**Bounded disposition: D2 — PARTIAL. Root NOT attested. No overall OPD promotion.**

The bounded P0 repair (W1) is complete, executed and committed. The native
qualification predicates (W2a/W2b/W3a/W3b) and the W4 seal/gates were NOT
executed in this session and are recorded as `NOT_EXECUTED`, not as passing.

## W0 — custody and toolchain (observed)

| Fact | Observed |
| --- | --- |
| Authorized workspace root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth` |
| Branch | `main` |
| Entry HEAD | `8815217747ca701767ff3393e574b2d1d7838741` |
| Entry tree | `965d577e421aacbec2a1e937876be64250b56ba5` |
| Tracked + staged dirt | NONE (`git status --porcelain` empty) |
| Active Git operation | NONE |
| Stashes | 1 (`SEP01-baseline-vscode`) — PRESERVED, untouched |
| Foreign worktrees | 3 prunable under `/private/tmp` — PRESERVED, untouched |

**Root adjudication.** The ACT's preparation observed the sibling clone
`.../SPbNIX/clinemm` at `fecae1557`. The authorized root of this session is
`clinemm-fourth`. `merge-base --is-ancestor fecae1557 HEAD` succeeded, so the
preparation HEAD **is an ancestor** of the observed HEAD; the 9 intervening
commits are `ACT-CLINEMM-CTX-01-C4` / `PRIVATE-TMP-R0-PERSISTENT-AUTHORITY-01-C4`
qualification work. The sibling `clinemm` checkout was found to carry
**unexpected tracked dirt** (5 modified `TWL-TL01-C5-R2` files) — that checkout
is HALT_CUSTODY and was left completely untouched.

**Frozen anchors — all seven reverified by `shasum -a 256` in this checkout and
byte-identical to the ACT values:**

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/opd02.pause-authority.dfy` | `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` |
| `apps/vscode/elm/pause-authority/vendor/pause-authority.js` | `1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1` |
| `tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy` | `d494a782336b08ea1ce5702ea077f6f0caf24921b443517ceaaa4e8bfd1d60c5` |
| `tools/formal-verification/verification/opd02c1.compiled-correspondence.ts` | `8eb36de0ca76130b0f67fba47b7d51fdc214b930d46befc3e30d4dc593dccbd1` |
| `tools/formal-verification/verification/opd02c1.compiled-correspondence.controls.ts` | `1d9f9693cc1999463fc037035a5c330fdd8dbc137fb2691f1facb7d5e510d45a` |
| `tools/formal-verification/verification/opd02c2.compiled-correspondence.ts` | `ed517b6a97957df2c3415b3889db8c308144c3ce2b5e93b8c5b2fd67e43ba665` |
| `tools/formal-verification/verification/opd02c2.compiled-correspondence.controls.ts` | `771c50ce057fd991200081b1f708feb19ff088adde4c11bd4d6a6fa2bf4443e9` |

C2 probe `.../w1/probe-w426-detail.mjs` recomputed digest
`ed480502678de77b29cf6524eaf4491296ad54c7ca2d3abe5ebffee11cb23ac3` — matches.

**Toolchain (actual observed).** `$HOME=/Volumes/UserData/Users/chistyakov`, so
`~/.bun/bin/bun` = `/Volumes/UserData/Users/chistyakov/.bun/bin/bun`, version
**1.4.4** (matches the `packageManager` pin). `/opt/homebrew/bin/bun` is
`Cellar/bun/1.3.14` and bare `which bun` is empty — the pin is the `~/.bun` one.
Pinned Nix shell `nix develop path:./tools/formal-verification` with a writable
`XDG_CACHE_HOME` (the default `~/.cache/nix/fetcher-cache-v4.sqlite` is READONLY:
`attempt to write a readonly database`) yields **dafny 4.11.0, z3 4.16.0,
node v22.22.3** — all three matching the ACT's historical expected values.
Host `/opt/homebrew/bin/node` is v26.0.0 and was NOT used for formal work.

## W1 — the P0 and the bounded repair (complete)

### Reproduced RED (frozen C2 probe re-run unmodified)

The RED raw text below is **transcribed verbatim from the in-session
observation** of the unmodified frozen probe (a separate RED raw file was NOT
written before the repair; the post-repair raw capture is
`w1/probe-green-raw.txt`). W4-26 observed:

```
=== W4-26 reason=twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum
  snapshots=1
  facts.evidence={"state":"unique","terminalStatus":"aborted","terminalOutcome":"applied","abortOrigin":"runtime_controlled_stop","stopAuthority":"runtime_hook","stopReason":"[STRING:68]"}
  resolution.diagnosis={"kind":"integrity_fault","fault":"unrecognized_producer_token"}
  resolution.detail=undefined
  sourceOccurrence=undefined
```

W4-25 / W4-24 / W4-16 were conserved in the same run. The 68-char token is
`twl_control_plane_bound_exhausted` (33) + `:` +
`no_item_owns_the_execution_quantum` (34).

### Causal boundary (established)

`sdk/packages/shared/src/runtime/model-behavior-trace.ts :: sanitizePayloadValue`
line 2380: `return value.length <= 64 ? value : \`[STRING:${value.length}]\``.
The **diagnostic** projection destroyed the exact admitted token before
`sdk/packages/core/src/runtime/observability/sdk-abort-cause-retention.ts`
(`payloadString(record, "stopReason")`, reading the already-sanitised payload)
could see it.

**The classification authority was intact** — no Elm change was required:
`apps/vscode/elm/pause-authority/src/Policy.elm` `decideRuntimeHook` already
recognises the exact 68-char token (and the bare prefix and
`:no_admissible_successor`) as `Caused TwlControlPlaneBoundExhausted`.

**C2's false GREEN, confirmed in source:**
`opd02c2.compiled-correspondence.ts` `ELIDED_STRING=/^\[STRING:\d+\]$/` and
`observeDetail` returning `classifierProjection(row, "READBACK_ELIDED:…")`
— i.e. re-classifying the roster's own stimulus instead of the corrupted
retained read-back.

### Repair (one production file, two additive hunks)

A FINITE, CLOSED, EXACT-MEMBERSHIP conservation boundary, bound to the
`stopReason` payload key and to the five admitted TWL typed hook tokens. The
general 64-char ceiling is unchanged; no prefix is exempted; no arbitrary string
is preserved; the completion-hold host reason is deliberately excluded (bounded
free text). Conserving an unrecognised long token is still elided, so the
boundary can never mint pause authority.

### Same-trace GREEN (raw: `w1/probe-green-raw.txt`)

Same frozen probe bytes, same command, only the shared `dist` regenerated
(`BUILD_MODE=package bun bun.mts`, exit 0; ignored build output only, no tracked
generated change). W4-26 now yields:

```
facts.evidence.stopReason = "twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"
resolution.diagnosis      = {"kind":"caused","cause":"twl_control_plane_bound_exhausted"}
resolution.detail         = {"stopReasonCode":"twl_control_plane_bound_exhausted:no_item_owns_the_execution_quantum"}
sourceOccurrence          = "occ_opd02c2_1"
```

W4-25 / W4-24 / W4-16 were UNCHANGED from baseline — the repair is additive.

### Executable witness (`w1/witness-c3-green-raw.txt`, 6/6 GREEN)

New ACT-owned files:
- `apps/vscode/src/sdk/__tests__/opd02c3.typed-stop-reason-conservation.witness.test.ts`
- `apps/vscode/vitest.config.opd02c3.ts` (own route; `@cline/core` aliased to the
  COMPILED `node_modules/@cline/core/dist/index.js` so producer / retention /
  resolver share ONE module instance)
- one base-exclude registration in `apps/vscode/vitest.config.ts`

The witness crosses the REAL seam (nothing stubbed) and reads the ACTUAL
retained resolution plus the ACTUAL committed and selected presentation:
C1 conservation for W4-25/26/27/15/16; C2 discrimination (identical coarse
cause, pairwise-distinct details, no `[STRING:…]` placeholder; W4-15 vs W4-16);
F1 fail-closed (long unrecognised, near-miss `…:extra`, 67-char truncated token
→ all still elided → `integrity_fault/unrecognized_producer_token`, no detail,
no occurrence); F2 fail-closed (wrong authority, unapplied outcome, foreign
session); F3 privacy unchanged (ordinary long → `[STRING:100]`; 81-char
arbitrary value under `stopReason` still elided; forbidden key `token` →
`[REDACTED_BY_TRACE_SCHEMA]`; 64 survives / 65 elides); F4 disabled trace
produces no record and no minted cause.

Two initial failures were **my own expectation errors** (a 60-char "truncated"
token and a 63-char "arbitrary" reason were both ≤64, so production correctly
preserved them); corrected to genuinely exceed the ceiling and re-run GREEN —
itself evidence that the 64-char ceiling is unchanged.

### Isolated ablation (`ABLATION`)

Repaired bytes sha256
`0c54be50b65863c31aca4ad38b7ee57169d92a0697109237148329d0014991d4`.
Boundary removed → rebuild → witness **RED (2 failed / 4 passed)**: C1 failed at
the read-back (W4-26 became `[STRING:68]`) and C2 failed because W4-26's coarse
cause became `undefined` — retained reason, authority and detail all lost, as
the P0 describes. Restored from the snapshot: recomputed sha256 **identical**
(`0c54be50…`), rebuild exit 0, witness **GREEN 6/6**.

### Commit

`711bf799f7c057c82aa1d65f21cdb1547588150c`, tree
`7964444014db24ee7cfc907a59cdac8a9fee84ac` — the bounded repair + its
executable GREEN witness. `git diff --check` exit 0. Targeted Biome clean.
`git status --porcelain` empty after commit.

**Environment limitation (honest):** git reported *"The '.husky/pre-commit'
hook was ignored because it is not set as executable"* (`.husky/pre-commit` is
`-rw-r--r--`), so the normal pre-commit hook did NOT execute. The hygiene
obligations were met by explicit `git diff --check` + targeted Biome instead.

### Inherited route conservation (`w1/inherited-opd02-route-raw.txt`)

`vitest.config.opd02.ts` → **24/24 GREEN** (4 + 20 tests) on the repaired tree.

## W2a / W2b / W3a / W3b / W4 — NOT_EXECUTED

Not performed in this session, and therefore **not** claimed:

- **W2a** — the versioned `opd02c3.*` strict comparator with the 137+ compared
  fields, the W1 boundary-specific fields, trusted invocation, the `R1/R2/R3/S`
  control set, and the REMOVAL of the C2 classifier-projection fallback.
  **The C2 false-GREEN fallback at `opd02c2.compiled-correspondence.ts:517/542-544`
  is still present in the tree; it was diagnosed, not yet removed.**
- **W2b** — the Dafny transport-conservation relation, per-member `dafny verify`
  + `dafny audit`, the 12 proof mutants, 21 adverse map, 10 executable classes,
  the new T1–T4 mutants, and the fresh disjoint replay.
- **W3a** — versioned A02 source admission and the scoped native gate PASS.
- **W3b** — the typed composed subject, independent native acceptance of the
  receipt, and strict literal CQ CURRENT.
- **W4** — the seal, and the two final host gates (`repository-hygiene`,
  `extension-typecheck`), which were deliberately left to LAST and not run.

## Disposition

`BOUNDED_C3_DISPOSITION = D2 OPD02_C3_REPAIR_OR_PARTIAL_EXACT_REOPEN_REQUIRED`

The P0 repair itself (W1) is achieved with RED → GREEN → ablation → exact
restore → commit, and the inherited route is conserved. Every native
qualification predicate is outstanding. Root is **not** attested.

`EXACT_REOPEN_CONDITION`: begin at W2a — version `opd02c3.*` strict
correspondence, remove the `CLASSIFIER_PROJECTION:READBACK_ELIDED` fallback so
an elided required read-back is RED/refusal, extend the closure to include the
executed comparator itself, then W2b formal/audit/mutants, W3a versioned A02
admission + scoped native PASS, W3b independent acceptance + strict literal
CURRENT, W4 seal + the two host gates.

