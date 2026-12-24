# ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01

Subject: `search_workspace_text` (SDT-05) fix-forward successor of C1
(`ACT-CLINEMM-SDT-05-C1-AUTHORITY-PHYSICAL-READ-BUDGET-AND-EXACT-CONTENT-CLOSURE-01`).
Two admitted temporal-authority defects only (P0-A receiving-side native read admission; P0-B
final registered-tool publication boundary); one bounded repair.

## Custody
- Repository root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-fourth`, origin
  `s1onique/clinemm`, branch `main`.
- ENTRY_HEAD `dcca924e7 2c2ca40926192fd40a69e754e6aca0` / TREE
  `8e0c56a24c7f276ea130fa9e296f00c255a6bf84` (the replayed source-equivalent of the reported
  FINAL `6fb44506…`; the historical `9347055c…`/`657a6690…`/`6fb44506…` commits also resolve).
- Protected `stash@{0} SEP01-baseline-vscode` preserved; parent C1 evidence bytes untouched
  (`shasum -a 256 -c SHA256SUMS` → 16 OK).
- Toolchain: bun `1.4.4`, node `v26.0.0`, dafny `4.11.0` (`/run/current-system/sw/bin/dafny`).
- Parent formal lineage preserved byte-for-byte: `sdt05.exact-content-search.dfy` SHA-256
  `5f1233e1…ba3a` (41 verified/0), `sdt05c1.authority-read-budget-exact-content.dfy` SHA-256
  `e9acc91562b458639659dc95ba9ce2d3c66b57809f3bd328ae4597b03df8b679` (51 verified/0),
  `sdt05c1.correspondence-harness.dfy` SHA-256
  `3d3ad91d27a69ca296d884e1043c5ce762c281cef3c10224b337108810080e77` (2 verified/0),
  C1 oracle `31f5d567587c10ca8a22306d8474b75b1b5a8778de2ebe311b581637ddeff393` unchanged.

## W0 — RED (reproduced on unmodified source)
`apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.witness.test.ts` pre-repair:
5 failed / 2 passed (A1, A2, A3, A4, B1 fail; both positive controls pass). raw/01-w0-red.txt.
- A1 authority loss during awaited lstat → open dispatched after loss.
- A2 authority loss at descriptor stat → content read after loss.
- A3 cancellation at descriptor stat → content read after cancellation.
- A4 short first chunk then loss → next chunk dispatched after loss.
- B1 authority revoked after kernel decision before outer await → tool published stale
  `complete/1 match` instead of `refused/0`.

## W1 — Production repair (2 files)
- `exact-content-search.ts`: `readFileBounded` re-consumes the invocation-bound guard after
  every awaited observation and immediately before every NEW native dispatch (before lstat,
  after lstat before open, after open, after descriptor stat before first read, before each
  `handle.read` chunk, after content, after metadata before promotion); a
  `guardObservedAuthorityLoss` latch keeps refused-over-cancelled precedence; physical charge
  conserved on partial/error paths; handle closed in `finally`; never opens before admission.
- `repository-inspection-tool.ts`: retains the SAME `bindSearchAuthority(host, resolved.authority)`
  across the awaited kernel call; synchronous `publicationAuthorized(...)` after the await and
  before `finalize`/return re-validates the original binding + C1 canonical path perimeter
  (factored `searchDisclosurePermitted`); failure → typed `authority_unavailable` refusal with
  no rows/previews/counts; no awaited work between decision and return.
- Decision relation (`exact-content-search-decision.ts`) unchanged; tool schema, description,
  read class, dogfood/profile defaults, finalizer unchanged.

## W2 — Formal qualification (executed)
- Successor model `tools/formal-verification/verification/sdt05c2.native-read-and-publication-boundary.dfy`
  SHA-256 `3f8f837b634e7e15c99afe98fee00c126f1ffeadaa4f3a240095ae1bbaa2b362` — C2-FA (guard
  observation phase datatype `BeforeLstat|AfterLstatBeforeOpen|AfterOpenBeforeStat|
  AfterDescriptorStatBeforeRead|BeforeEachChunk|AfterContent|AfterMetadata`, `StepNative`/`RunNative`,
  defect `StepCached`/`RunCached`, lemmas FA1–FA7) and C2-FB (`Binding`/`PubAuthority`/`PubRow`/
  `Publish`, lemmas FB1–FB5). Verified 25/0; audit 0 findings.
- Harness `tools/formal-verification/verification/sdt05c2.correspondence-harness.dfy` SHA-256
  `cdea82865410035a4326485e458168c2ca7d5579ecaecb416fa87620e606408d` — verified 8/0; audit 0
  findings; emits 10 `SDT05C2_FA/FB` rows.
- Executed: parent verify 41/0 exit 0; C1 model 51/0; C1 harness 2/0; C2 model 25/0; C2 harness
  8/0; `dafny audit` 0 findings exit 0 for all five. `dafny run --target:py` emits 10 rows
  matching the frozen fixture (`ROWS_MATCH_FROZEN_FIXTURE`).
- Delta oracle frozen `apps/vscode/src/sdk/__tests__/fixtures/sdt05c2.oracle-rows.txt` SHA-256
  `b61770fc563282c8182a5c2b1687dffffc33bda1f8cc8a4aa87676ec4d147f6e` (10 rows: 5 FA + 5 FB).
- Production correspondence `apps/vscode/src/sdk/sdt05c2.native-read-and-publication-boundary.correspondence.test.ts`
  (17 tests): FA via instrumented actual default reader; FB via real registered tool +
  deterministic egress barrier; missing=0 duplicate=0 extra=0 mismatch=0 denominator=10;
  4 comparator self-tests (mismatch/missing/extra/duplicate).
- Historical oracle re-execution: SDT-05 correspondence 29/29 pass; C1 correspondence 23/23 pass
  (fixtures unchanged).
- Negative controls (isolated `*.mutation.ts`, disposable mutant module copies via
  `withMutableModule`, production restored, each EXIT=1 with intended mismatch):
  - NC-A `sdt05c2.ncA.read-admission.mutation.ts` — omit pre-chunk receiving recheck → mutant
    reads=2/returned=7 vs oracle reads=1/returned=3.
  - NC-B `sdt05c2.ncB.publication-gate.mutation.ts` — omit post-await publication gate → mutant
    status=complete/disclosed=1 vs oracle refused/disclosed=0.
  - Receipts: w2/07-nc-a-nc-b-receipts.log.

## W3 — GREEN, conserved regressions, host gates
- C2 witness 7/7; C1 witness 20/20.
- Combined SDT-05 focused (6 files) 123 tests passed; combined SDT-05+SDT-01 (10 files) 190
  tests passed (counts overlap; not summed).
- Incumbent repository-inspection regressions (2 files) 26 tests passed.
- `check-dogfood-feature-conservation.ts`: OK, 10 runtime capability switches inventoried.
- `bun run verify:repository-hygiene`: PASS (26534 tracked paths, 0 ephemeral root fixtures,
  0 non-portable tracked paths), exit 0.
- `apps/vscode` `bun run check-types`: exit 0.

## W4 — Evidence and identities
- Evidence root `.factory/evidence/ACT-CLINEMM-SDT-05-C2-NATIVE-READ-ADMISSION-AND-FINAL-PUBLICATION-BOUNDARY-CLOSURE-01/`
  with `REPORT.md`, `SHA256SUMS`, `raw/`, `w2/`, `w3/`.
- SUBJECT `7342ef54e9f065d76eda803fb9216fd859c608fa` / tree
  `5c7b872ef15d7b28574edad5b630c7f4ae36cd89`; FINAL = the evidence commit.
- No push, no release, no VSIX, no install, no GUI. No Seatbelt change. No unrelated product change.

## Limitations
- Native/live extension-host qualification NOT_EXECUTED; economic effect UNMEASURED.
- No OS-race-proof or hard-wall-clock claim; an already-dispatched opaque OS read is not
  interruptible; no claim beyond the tool return boundary (later delivery outside this scope).
