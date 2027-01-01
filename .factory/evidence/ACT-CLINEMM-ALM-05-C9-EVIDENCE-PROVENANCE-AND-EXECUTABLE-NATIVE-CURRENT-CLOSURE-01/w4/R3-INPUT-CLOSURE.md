# ALM-05 C9 W4/R3 — complete native and joined input closure

ACT: `ACT-CLINEMM-ALM-05-C9-EVIDENCE-PROVENANCE-AND-EXECUTABLE-NATIVE-CURRENT-CLOSURE-01`
Item: `c9-input-closure`
Class: **REAL_PRODUCTION_SEAM** for the roster derivation and fingerprint; drift
controls use isolated in-memory substituted bytes of the ACTUAL committed files
(no production file modified). LIVE_BEHAVIOR_NOT_OBSERVED. PUSH=NONE.

## 1. What was actually wrong

Two independent rosters existed and disagreed:

| Roster | C8 size | Omitted load-bearing inputs |
| --- | --- | --- |
| `ALM05_COMPOSED_SOURCE_INPUTS` (`verification/alm05.composed.campaign.ts`) | **35** | receiving controller, auto-approval owner, shared agent runtime, shared LLM tool projection, chat renderer, the whole correspondence engine, the observation emitter, `alm05c8.q-remaining-receiving` witness, correspondence/receipt control witnesses, `freshness-status`, devshell pin, `package.json` |
| `ALM05_CORRESPONDENCE_INPUT_ROSTER` (`verification/alm05.correspondence.manifest.ts`) | **6** | everything except the two `.dfy`, the manifest, the collectors, the validator and `Domain.elm` |

The observed C8 composed literal had 35 paths (the earlier "36" figure was the
line span including the terminating `] as const;`, verified against
`git show HEAD:...alm05.composed.campaign.ts` lines 92–127).

## 2. Correction

New canonical module
`tools/formal-verification/verification/alm05.source.closure.ts`:

- `ALM05_SOURCE_CLOSURE` — **55** ordered `{ path, role }` entries covering the
  formal model + oracle + toolchain pins (`flake.nix`, `flake.lock`,
  `package.json`), the campaign declaration / receipt parser / composed-family
  dispatch / canonical registration / selector / freshness gate, the whole
  correspondence engine (manifest, collectors, joined run, validator,
  conservation), the receiving/settlement/identity owners (`message-translator`,
  session-event coordinator, message coordinator, id minter, `SdkController`,
  `session-auto-approval`), the shared runtime (`agent-runtime`,
  `sdk/packages/shared/src/llms/tools.ts`, runtime event adapter), the chat
  renderer (`ChatRow.tsx`), the compiled Elm asset + checksum + four Elm
  sources, the frozen corpus, the observation emitter, all registered ALM-05
  receiving witnesses including `alm05c8.q-remaining-receiving`, and the
  correspondence/receipt control witnesses.
- `ALM05_SOURCE_CLOSURE_PATHS`, `alm05ClosureFingerprint(members)` (sha256 over
  `path:digest` lines in CLOSURE ORDER; `MISSING_CLOSURE_MEMBER:<path>` when a
  member is absent), `sha256Hex`.
- `ALM05_C8_COMPOSED_ROSTER_PATHS` (35) and
  `ALM05_C8_CORRESPONDENCE_ROSTER_PATHS` (6) retained only to record the delta.

Both consumers now derive from the ONE list:

- `ALM05_COMPOSED_SOURCE_INPUTS = ALM05_SOURCE_CLOSURE`
- `ALM05_CORRESPONDENCE_INPUT_ROSTER = ALM05_SOURCE_CLOSURE_PATHS`

So the two rosters cannot disagree (no inconsistent digests, no relabelled
observations).

## 3. Recorded roster sizes and deltas (observed)

| Measure | Value |
| --- | --- |
| canonical closure | **55** |
| C8 composed roster | **35** |
| C8 correspondence roster | **6** |
| added since C8 composed roster | **20** |
| added since C8 correspondence roster | **49** |
| C8 roster paths dropped | **0** (closure is a strict superset) |
| closure paths missing/unreadable on disk | **0** of 55 |

## 4. Executed controls

`~/.bun/bin/bun test tools/formal-verification/status/alm05.source.closure.test.ts`
→ **19 pass / 0 fail** (219 expects):

- both rosters equal the canonical closure;
- every closure path exists and reads (baseline acceptance);
- roster sizes and deltas recorded; no C8 roster path dropped;
- every previously omitted load-bearing path is present;
- **12 independent per-path drift controls** — for each formerly omitted path,
  substituting drifted bytes changes EXACTLY that one digest, changes the
  canonical closure fingerprint, and leaves the OLD C8 composed-roster
  fingerprint UNCHANGED (the reproduced blindness), with restore reproducing the
  baseline fingerprint;
- a missing member is refused (`MISSING_CLOSURE_MEMBER:…`);
- the fingerprint is order-canonical (caller order does not matter).

Joined re-run with the R1 controls and the C8 validator controls:
`bun test alm05.source.closure.test.ts alm05.correspondence.provenance.test.ts alm05.correspondence.validator.test.ts`
→ **64 pass / 0 fail** (362 expects).

Conservation of the native receipt/collector controls after the roster change:
`bun test alm05.composed.receipt.test.ts alm05.composed.collector.test.ts`
→ **51 pass / 0 fail** (114 expects).

## 5. Residuals NOT claimed

The executable native campaign CLI and content-derived receipt validation (R4),
the fresh formal/audit/mutant execution, pinned toolchain readiness, the joined
run on a committed qualifying subject and native `CURRENT` remain outstanding.
