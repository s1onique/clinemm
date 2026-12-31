# ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01

ACT_ID=ACT-CLINEMM-OPD-02-C1-POST-INTEGRATION-EXECUTABLE-QUALIFICATION-AND-NATIVE-CURRENT-01

## Disposition

BOUNDED_C1_DISPOSITION=D2_PARTIAL — OPD02_C1_POST_INTEGRATION_QUALIFICATION_PARTIAL_EXACT_REOPEN_REQUIRED

Source qualification of the implemented typed pause authority is **established** through W0,
W1 (integrated real-seam conservation), W1b (executed compiled-Dafny strict comparison) and
W2 (fresh verify/audit, semantic mutation campaign, admissions controls, independent replay).
**W3 (native composed registration + independent acceptance + genuine CQ CURRENT) and W4
(final seal, host gates) are NOT_EXECUTED.** The bounded D1 target
`OPD02_C1_POST_INTEGRATION_SOURCE_QUALIFIED_AND_NATIVE_CQ_CURRENT` is therefore **NOT MET**:
its predicates are conjunctive and the native-CURRENT predicate is absent.

Root is **NOT attested**. No overall OPD qualified handoff is claimed.

This report is sealed as a **partial record**, not a qualifying receipt.

---

## 1. Custody and entry identity

ENTRY_HEAD_TREE_ROOT_ORIGIN_BRANCH_CUSTODY=
- Absolute root `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-review`, branch `main`.
- ENTRY_HEAD `519eba85ca267b241c1710bc6ee3c54c4a3dd6fa` / ENTRY_TREE `007a5c5b5ab9cd6ffdeed5e741113ca23e92ce69` (equals `origin/main` at preparation).
- Custody at entry: clean tree, one worktree, zero stashes, no rebase state directory. A leftover `.git/REBASE_HEAD` marker (byte-identical to `ORIG_HEAD`) is NOT an unresolved rebase; `git status` clean, `rebase-merge` absent. Verdict `CLEAN_INTEGRATED_SUBJECT`. Detail: `w0/CUSTODY.md`.
- **HEAD advanced during this ACT** to `b04830675090653f209246eb13c65bf10fc5c57f` — the ACT's own W1b commit (6 files, +2419). Classified as an ACT-owned additive qualification commit, not foreign drift. `git status --porcelain --untracked-files=no` reported zero tracked modifications at the time of inspection.

ORIGINAL_OPD02_AND_INCOMING_CTX_INTEGRATION_DELTA=
- Original OPD-02 `1eee9bd90f3265d1c3b8d97dd63b566ee5fe8b0f` → integrated `519eba85…`: 128 files, +22671 / −451.
- Integrated parent `cae266f88de040b3e4ec9c1653e4d4dcb139acfe` → integrated: 68 files, +9309 / −166 (the rebased OPD-02 landing).
- Single conflicting coordinator `apps/vscode/src/sdk/sdk-session-event-coordinator.ts`: OPD's optional `holdReason` argument on `setTurnPhase` and its `c10HoldReason` value at `session-event-bcb-hold-resumable` coexist with CTX's occurrence-aware context accounting. Coexistence was subsequently demonstrated **causally**, not by static search — see §2.
- Closure roster: `w0/closure-paths.txt` (195 paths), `w0/frozen-closure-main.txt` (sha256 per path, recomputed from committed blobs, 0 absent).
- No rebase, reset, cherry-pick or push was performed.

FROZEN_MODEL_ELM_SOURCE_VENDOR_AND_RUNTIME_IDENTITY=
- `tools/formal-verification/verification/opd02.pause-authority.dfy` = `7d42a4dba6a9d7e5c9a66e89cc763d314ff7e7c670e6d811a9bd0affea63785d` — **MATCH** to the sponsor-frozen anchor.
- `apps/vscode/elm/pause-authority/vendor/pause-authority.js` = `1bbaef3968746c731a5a6c5c5cb71ea207949d705696b6c194e0e95adc2d0fd1` — **MATCH**.
- The vendor bundle digest was re-observed *inside the witness process* as the actually loaded classifier, proving the frozen bytes are what executed rather than a source stub.
- Predecessor evidence root `.factory/evidence/ACT-CLINEMM-OPD-02-TOTAL-TYPED-PAUSE-AUTHORITY-01/evidence/` holds exactly its seven recorded files; preserved byte-exact and unmodified. No predecessor checksum manifest exists, so a **separate** C1 inventory was computed; no retroactive sealing claim is made for the predecessor.

---

## 2. W1a — integrated real-seam conservation

OPD02_REAL_SEAM_24_AND_RENDERED_7_CONSERVATION=
- Incumbent OPD-02 route (`apps/vscode/vitest.config.opd02.ts`, sha256 `9b5cffe6375a814b8959ade812e6e0b12064268929b0f08b1a7081dd449b3965`, byte-exact/untouched), unfiltered on its two real witnesses: **2 files / 24 passed (24)**, exit 0 — observed both pre- and post-SDK-rebuild.
- Rendered consumers (`opd02.w3.rendered-consumers.test.tsx`) in the owning webview config: **1 file / 7 passed (7)**, exit 0.
- Affected incumbent pause/TWL regressions (pause-occurrence-authority, authoritative-pause-reason-projection, pause-terminal-application-authority, TWL connected-pause C4): **4 files / 29 passed (29)**, exit 0.
- Detail: `w1/W1A.md`; raw logs `w1/opd02-route*.log`, `w1/opd02-rendered-after-sdk-rebuild.log`, `w1/opd02-affected-*.log`.

CTX_C1_OCCURRENCE_ACCOUNTING_AND_BCB_HOLD_FORWARDING=
- CTX-01-C1 owning commands conserved: `apps/vscode` 4 files / **58 passed**; `sdk/packages/core` `runtime-event-adapter.ctx01-c1-bridge` **5 passed**; webview `contextAccountingFooter.c1` **4 passed**.
- ACT-owned integrated witnesses (`vitest.config.opd02c1.ts`): **2 files / 8 passed (8)**, exit 0.
  - Genuine identified-vs-unidentified context delivery discriminator on the integrated coordinator: `usage` delivery WITH `occurrenceId` → `logicalRequests=1`, coverage `available`; the same delivery WITHOUT `occurrenceId` → coverage `unavailable`, no fabricated logical request. The pair is `available|unavailable` on identical coordinator bytes.
  - Actual BCB hold publication from the coordinator with **two distinct canonical HOLD reasons** (`held_obligation`, `owner_still_running`), proving the `c10HoldReason` forwarding is **causally load-bearing** rather than a static search match, on the REAL coordinator + REAL `TurnStateTracker.setWithWriter` + REAL compiled-Elm `resolvePauseCauseForWriter`. Prior phase/owner/sequence/admission and the actual applied stop remain distinct from arbitrary transcript command denial.
- Compiled SDK artifacts were observed STALE relative to committed CTX source (`occurrenceId core=0 agents=0`) and refreshed by the **canonical** `bun run build:sdk` (exit 0). After: `occurrenceId core=1 agents=1`, `effectiveCapacity core=1 agents=1`. Both dist files are gitignored — no tracked byte changed. Every route was re-executed after the refresh and stayed GREEN.

---

## 3. W1b — executed compiled-Dafny correspondence

The predecessor's 42/42 was **not** a compiled-Dafny oracle: `opd02.formal-verify.ts` called `dafny verify` but derived its expected rows from handwritten TypeScript functions (`oracleDecide`, `oracleApplied`, …). That correction is honoured here. The original driver remains byte-exact; a **versioned successor** reuses only its actual-side input/observer logic.

- Harness `tools/formal-verification/verification/opd02c1.compiled-oracle.harness.dfy` includes `opd02.pause-authority.dfy` **byte-exact**, is compiled with pinned `dafny build --target:js` into a unique outside-repository scratch directory, and the resulting JavaScript is **actually executed** under pinned Node. `main` invokes the verified functions; constructors and output serialization only — no copied classification logic, no expected constants, no canned JSON, no unchecked narrowing, no bypassed verifier.
- Strict ordered bidirectional comparator (`opd02c1.compiled-correspondence.ts`) and admission controls (`opd02c1.compiled-correspondence.controls.ts`), committed in `b04830675`.
- Observed: **56 required / 56 executed / 56 compared / 56 passed rows; 70 fields compared / 70 passed; 0 mismatches; 0 skips; dispatch 56.** The 42 incumbent IDs are conserved and additive integration/identity rows appended (rows 43–56).
- Raw expected/observed: `w1b/opd02c1-compiled-correspondence.raw-oracle.txt`; receipt `w1b/opd02c1-compiled-correspondence.receipt.json`.

FIRST_EXECUTED_COMPILED_COMPARISON_COMMIT=
Executed against source subject ENTRY_TREE `007a5c5b5ab9cd6ffdeed5e741113ca23e92ce69`; the harness/roster/comparator/controls that performed and recorded it are committed as SUBJECT_HEAD `b04830675090653f209246eb13c65bf10fc5c57f`.

ROSTER_42_CONSERVATION_AND_ADDITIVE_CASES=
42 incumbent IDs conserved verbatim; 14 additive rows covering the missing formal-vs-host boundaries: accepted BCB distinct HOLD reasons and actual integrated forwarding; applied vs rejected/request-only; stale/foreign occurrence and epoch/owner; duplicate/ambiguous retained evidence; independently expected vs latest identity; terminal/straggler no-op; non-pause clears reason; selector mismatched seq; invalid decoder/kernel fault stays atomic/fail-closed.

PER_FAMILY_AND_TOTAL_REQUIRED_EXECUTED_COMPARED_PASSED_ROWS_FIELDS=
Total: required 56 / executed 56 / compared 56 / passed 56 rows; fieldsCompared 70 / fieldsPassed 70. Per-family breakdown is recorded in the comparator receipt and reproduced identically by the independent replay.

RAW_EXPECTED_OBSERVED_AND_MISMATCHES=
Mismatch count **0**. Both sides were separately executed and bound to the same source/roster/invocation. No mismatch log exists because none occurred.

COMPILED_ORACLE_BUILD_NODE_ARTIFACT_IDENTITY=
Pinned toolchain resolved explicitly via `nix develop path:./tools/formal-verification` (Nix 2.34.8) with a writable per-run `XDG_CACHE_HOME` (host `~/.cache` is not writable in this sandbox):
- dafny `/nix/store/n51w75qrs753nhqj7snk1flf1j41kk7q-Dafny-4.11.0/bin/dafny` — 4.11.0
- z3 `/nix/store/0zi7hwqgyplqa2acwrwpy3hlbrz1jgly-z3-4.16.0/bin/z3` — 4.16.0
- node `/nix/store/k1yy2d1h7pvpac7m14vmaw23j529fpza-nodejs-22.22.3/bin/node` — v22.22.3
Pinned digests: `flake.lock` `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`; `package-lock.json` `2cff087794adce98b917143c84d034c36b2802dc755dbf624f27ce0317dbbf7e`.
Compiled oracle JS artifact sha256 `78ef1fe61b2447a8af8ec27929febff867ac52a13f82dade78c6318d04c28b5b`; oracle stdout sha256 `37cf1e8ff6f895f7ad8c5a8cab187fdb5ee77ea34472993f7e7c7374267b6673`.

ACTUAL_LOADED_ARTIFACT_AND_TOOLCHAIN_PROVENANCE=
Host (unpinned) tools observed in this session: bare `bun` = **1.3.14**; `/opt/homebrew/bin/node` = **v26.0.0**; `~/.bun/bin/bun` **does not exist** (execvp ENOENT). None is the pinned formal toolchain and none was substituted for it. Witness processes verified resolved and actually-loaded compiled module identity (dist-only `ClineCore` exports; vendor bundle digest equal to the frozen anchor). Source-stub substitution is a failure condition and did not occur.

---

## 4. W2 — fresh formal verification, audit, mutation, controls, replay

DAFNY_PER_FILE_TRANSITIVE_VERIFY_AUDIT_ASSUMPTIONS=
- `dafny verify` **and** `dafny audit` executed per member on the committed candidate, each with captured argv/cwd/version/exit/stdout/stderr.
- `opd02.pause-authority.dfy`: **47 verified, 0 errors** — matches the historical expectation.
- `opd02c1.compiled-oracle.harness.dfy`: verified count discovered and frozen only after real execution (own log retained).
- Logs: `w2/verify-opd02.pause-authority.log`, `w2/audit-opd02.pause-authority.log`, `w2/verify-opd02c1.compiled-oracle.harness.log`, `w2/audit-opd02c1.compiled-oracle.harness.log`; driver `w2/verify-audit.sh`.
- Build/run receipt is independent of model-level verify, so included modules cannot escape verification.
- No axioms, no `verify false`, no admits, no disabled verification, no permissive timeout acceptance. The frozen model was not modified and no source-mapped premise was weakened.

INCUMBENT_12_ACTUAL_MUTANTS_AND_21_ADVERSE_ID_MAP=
- The incumbent 12 actual model edits (`opd02.mutants.ts` roster) ran against a **clean same-run 47/0 baseline**: **12/12 killed**, each with an exact semantic rejection target (`failingLemmas`), zero syntax/parser/type/import/timeout/infrastructure exits (`syntaxError:false`, `semanticRejection:true`, exit 4). Summary: `w2/mutants12.summary.json`.
- The **21 committed `opd02_m*.dfy` adverse modules are a distinct roster** and were **NOT** counted as 21 kills. Each was executed individually with its own log (`w2/adverse/opd02_m01..m21.*.log`) plus paired baselines (`w2/adverse/baselines-paired.log`). Every original adverse ID is mapped to an executed named discriminator in `w2/adjudication-map.json`; none silently retired; overlapping or intentionally-false-assertion variants carry a valid paired baseline/control or map to an actual semantic mutation of the composed relation.

SEMANTIC_KILLS_BY_CLASS_PROOF_VS_COMPILED_RESTORE=
Two **distinct, separately disclosed** classes:
- **Proof-level** (Dafny verify rejects the perturbed model) — **12/12**: drop reachable writer; drop reachable SDK cause; conflate two causes; accept request-only; accept wrong authority; accept foreign occurrence; duplicate-as-new / foreign-as-duplicate; missing expected occurrence binds; retain reason on non-pause; bypass strict decoder; ignore selector sequence; permit recovery from integrity fault.
- **Executable-level** (compiled-oracle mismatch against the unmutated baseline) — **10/10**, survivors `[]`, `baselineRows 56`, frozen-model sha256 unchanged before **and** after (`7d42a4db…` = `7d42a4db…`, `modelBytesUnchanged: true`), scratch root outside the repository, exact restore of scratch bytes. Summary `w2/exec-kills.summ.json`; runner `w2/exec-kills/run-execkills.sh`.
  Classes closed: hold reason collapse; copy previous reason; non-pause clears reason; selector mismatched sequence; invalid decoder fails closed; independently expected vs latest identity; rejection vs applied stop; generic fallback; bounded detail projection collapse; missing reason on valid resumable commit.
- Every kill is a single-anchor perturbation with a changed digest and a distinct mutant case; equivalent candidates were replaced, not re-counted. Zero unresolved survivors.

COMPARATOR_AND_TRUSTED_ADMISSION_CONTROLS_DISPATCH=
- Trusted generation pattern used (process-owned invocation/scratch + independent receipt validation; not caller-chosen run-ID relabelling).
- Baseline valid admission: **exactly one comparator dispatch**, 56 rows consumed.
- Refusals observed **before** row consumption for: stale HEAD/tree/inputs, unrelated invocation pair, duplicate JSON key, malformed/unknown schema or roster, missing artifact, altered digest, unresolved/wrong loaded core/agents/Elm artifact, missing/duplicate step, missing/extra/reordered/duplicate row or field, malformed enum/type, empty rows, and valid-shaped wrong authority/cause/detail/epoch/sequence/occurrence/hold/settlement. Comparator value controls reach the **intended** comparison rather than being refused by a stale hash.
- Logs: `w1b/controls-run-1.log`, `w1b/controls-run-2.log`, `w1b/opd02c1-compiled-correspondence.controls.json`.

FRESH_INDEPENDENT_REPLAY=
Independent fresh invocation in a **disjoint** scratch directory regenerating **both** sides: `ok: true`, `failures: []`, `rowDiffs: []`, dispatch 56, totals identical (56/56/56/56, 70/70). Base and replay artifact digests are **equal** (`78ef1fe6…`) and stdout digests are **equal** (`37cf1e8f…`), so the replay is a genuine regeneration, not a re-read of historical raw. Artifacts: `w2/replay/replay-compare.json`, `w2/replay/replay-run.log`, `w2/replay/receipt/`.

## Post-execution review

D2_PARTIAL remains authoritative.

Both host gates passed on b04830675.
Native registration, acceptance and CURRENT remain outstanding.

Independent review reproduced three false-GREEN controls
against the committed comparator:
- Historical receipt with nonexistent executable paths.
- Divergence between raw stdout and parsed oracle rows.
- E9 reconnaissance detail collapsed into recovery detail.

Each returned dispatch=56, 70/70 fields passed, zero mismatches.

The compiled oracle and baseline observations are preserved,
but strict admission and detail correspondence are not qualified.
This evidence is historical and not eligible for native acceptance.
