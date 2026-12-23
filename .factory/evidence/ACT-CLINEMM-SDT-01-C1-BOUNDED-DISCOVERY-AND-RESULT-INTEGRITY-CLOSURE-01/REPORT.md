# ACT-CLINEMM-SDT-01-C1-BOUNDED-DISCOVERY-AND-RESULT-INTEGRITY-CLOSURE-01

Terminal disposition: **D1 — SDT01_C1_BOUNDED_DISCOVERY_FORMALLY_SOURCE_QUALIFIED**
(a single bounded repair; production-path failure/budget/cancellation/output
witnesses + executed Dafny proof + correspondence + mandatory host gates).

## Custody

- ENTRY_HEAD `1648eb8911865d84d5f1009035d76363c27a5032` / tree `b7fea65dff76ae29e04bfcbef604f335327da6e0` (clean `main`).
- SUBJECT_HEAD `c65f68f35029416f28a7190c3a55fe31607ecde4` / tree `bd80e123331550ab041a8d4db6e45306c078c45e` (source delta).
- FINAL_HEAD = the evidence commit on top of SUBJECT (this directory; see terminal report / `git log`).
- Parent ACT evidence under `.factory/evidence/ACT-CLINEMM-SDT-01-NATIVE-WORKSPACE-GLOB-DISCOVERY-01/` was left byte-unchanged; protected stashes untouched; no fetch/pull/rebase/prune; no push/release/VSIX.

## W0 — actual seams and RED

Production seam: `createGlobWorkspaceFilesTool` -> `runGlobWorkspaceFilesToolRequest` ->
`runGlobWorkspaceFiles` / `globDirectoryBounded` (`apps/vscode/src/sdk/repository-inspection.ts`).
RED baseline at pre-repair HEAD reproduced via the real tool route on inert temp
fixtures: 7/7 probe assertions failed (exit 1), log `w0/red-baseline.log`.

## W1 — frozen result status, error conservation, host limits, cancellation

- Pure decision relation extracted to `apps/vscode/src/sdk/glob-discovery-decision.ts`
  (consumed by production; no parallel unused reference). Frozen precedence:
  `refused(authority_unavailable) > cancelled > truncated(first cause) > no_matches > complete`.
- Result integrity: an enumeration failure (base or child `opendir`/read) is
  `enumeration_error` -> explicit `truncated` (never `complete`/`no_matches`); a
  genuinely missing base (`ENOENT`/`ENOTDIR`) stays `not_found` distinct from an
  inaccessible base (non-absent stat failure -> `enumeration_error`). Intentional
  exclusions (protected paths, links, non-matches) are NOT failures. Authority
  loss remains fail-closed `refused` with no disclosure.
- Host-owned limits conserved: maxGlobChars=256, maxEntries=200,
  maxVisitedDirectories=2000, maxElapsedMs=2000, maxOutputChars=65536, plus new
  aggregate `maxConsideredEntries=20000` (all attempted entries charged before
  work) and `maxPendingDirectories=2000` (BFS staging queue cap). The model may
  only narrow `limit`, never raise host ceilings.
- Cancellation: native async `fs.promises.opendir` streaming with a bounded
  per-directory buffer (no whole-directory materialization/sort), deterministic
  byte-order sort over the bounded admitted buffer, monotonic deadline
  (`performance.now()`) + `AbortSignal` checked at scheduling/entry boundaries
  and after awaited reads; protected handle cleanup in `finally`; stop once
  terminal. OS I/O interruption is not claimed; no further work/result admission
  after the deadline/abort is observed.
- Output bound: `maxOutputChars` measured in UTF-8 bytes of `JSON.stringify(result)`
  with a reserved terminal-envelope allowance (`computeGlobEnvelopeReserve`),
  whole entries only, re-bound authoritatively at the tool-result boundary.

## W2 — Dafny proof + correspondence

- Model: `tools/formal-verification/verification/sdt01c1.bounded-discovery.dfy`
  (SHA-256 `2c12743483edb2cdd672e52450bbaa969e661f1fdead4f083d508829a6b95288`).
  Mirrors the pure relation (Step/Classify/IsTerminal/Finalize/Run/Inv/RemainingBudget);
  F1–F6 lemmas + positive/negative witness lemmas + no vacuous always-refuse
  (Complete/NoMatches reachable), plus a correspondence `Main`.
- `dafny --version` 4.11.0; `dafny verify sdt01c1.bounded-discovery.dfy` ->
  `44 verified, 0 errors` (exit 0); `dafny audit` -> `0 findings` (exit 0).
  Logs: `w2/dafny-verify.log`, `w2/dafny-audit.log`.
- Oracle: `dafny run --target:py` emitted 15 deterministic `SDT01C1_ROW` rows
  (`w2/oracle-rows.log`).
- Correspondence: `apps/vscode/src/sdk/sdt01c1.bounded-discovery.correspondence.test.ts`
  runs the same 15 event vectors through the real production relation and matches
  every oracle row + covers all frozen statuses/causes (16/16).
- Negative control (isolated outside vitest default GREEN): `apps/vscode/src/sdk/sdt01c1.correspondence-mismatch.mutation.ts`
  deliberately fails with `CORRESPONDENCE_MISMATCH_DETECTED` (exit 1), log
  `w2/mutation-mismatch.log`.
- Proof limits: the model does not prove real filesystem stability, OS authority,
  clock accuracy, native I/O promptness, or serializer byte-cost; those are
  qualified by the seam tests/correspondence.

## W3 — executable GREEN witnesses

`apps/vscode/src/sdk/sdt01c1.bounded-discovery.witness.test.ts` (12/12) covers:
exclusion not an enumeration failure; empty `no_matches`; symlink conserved;
aggregate entry budget truncates + caps considered work; mid-flight AbortSignal
after an admitted read is terminal + handle closed once + no disclosure; pre-abort
control opens nothing; child/base authority loss `refused` with no disclosure;
long/escaped/Unicode names exact-fit + one-over within cap (valid JSON); minimal
truncated envelope bounded; deterministic complete result + follow-up read;
relative directory semantics.

## Mandatory gates

- Focused suites (probe + witness + correspondence + incumbent sdt01 + aa0522c1):
  5 files, 64 tests passed, exit 0 (`gates/focused-suites.log`).
- Repository hygiene: PASS, exit 0 (`gates/repository-hygiene.log`).
- apps/vscode extension typecheck (`tsc --noEmit`): exit 0 (`gates/extension-typecheck.log`).

## Handoff

Dogfood feature registry untouched (reused the incumbent repository-inspection
gate; no new runtime capability switch). LIVE_QUALIFICATION=NOT_EXECUTED;
ECONOMIC_EFFECT=UNMEASURED. Next independent ACT: SDT-02 revision-safe formatter
integration. No push/release/VSIX.
