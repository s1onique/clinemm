# ACT-CLINEMM-ALM-05-C10 — TERMINAL REPORT (PARTIAL / D2)

**Disposition: D2 — `ALM05_C10_ACCEPTANCE_OR_EXECUTABLE_NATIVE_CURRENT_RESIDUAL`.**
Root remains **UNATTESTED**. This is NOT a D1 seal.

`SOURCE_QUALIFIED` (partial) | `LIVE_BEHAVIOR_NOT_OBSERVED` | `PUSH=NONE`
`PRODUCTION_DELTA=NONE` | `MODEL_DELTA=NONE` | `CORPUS_DELTA=NONE` (re-verified below)

## 1. Identity

| fact | value |
| --- | --- |
| ENTRY HEAD / tree | `d4371591ef2e4520323c77701d55bec0fde6cfe1` / `4cc65e1798b8c39e618b9089cad412aa7a1b0ccc` |
| QUALIFYING/FINAL HEAD (this account) | `571d3807eca298ec1658b4292c9eda2f8fe50edf` / `5c08af8791b3a51d9a565c00698ee67ae1fa6e45` |
| branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| protected stashes (untouched) | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip), `7e501263a5a52a1793458e4d273ab29f9622461d` (WIP b2bf0c6c1) |
| reported C9 anchor | `d5919a70…` NOT an ancestor; merge-base = `179a631dc162f7e0a0c0af7399abc0b0a71fc2ca` (C8 W3b) — C9 chain was rebased; intervening commits are the additive C10 chain |

Owned commits made in this session (all via normal hooks, explicit path staging,
no reset/rebase/stash/push):

| commit | content |
| --- | --- |
| `67e224048` | W2f R:Q15 evidence (the one owed staged file inherited at entry) |
| `a1199a31f` | **W1c repair**: canonical closure 76 → 85 |
| `0646888c3` | W1c evidence |
| `571d3807e` | W2g replay-conservation evidence + exact residuals |

## 2. Frozen invariants (re-measured at W0 and again at this account)

| artifact | bytes | SHA-256 |
| --- | --- | --- |
| frozen corpus `…AA-05-34…/w0/workload-ledger.json` | 196249 | `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad` (108 occurrences / 108 unique keys) |
| model `alm05.typed-policy-refusal.dfy` | — | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| oracle `alm05.typed-policy-refusal.oracle.dfy` | — | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |
| compiled Learn kernel `vendor/learn-decision-authority.js` | 81106 | `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` |
| Elm policy source `src/Domain.elm` | 5357 | `fe996ae58e5d0713c41fd1eda51c158ebd9a4bd42e40c63ae18098aed81920a7` |

## 3. Executed this session (all fresh, on the admitted subject)

| item | execution | result |
| --- | --- | --- |
| W0 admission | custody + C9-anchor reconciliation + invariant re-measurement | anchors match; C9 anchor not an ancestor (merge-base `179a631d…`) |
| W1a C9-P0-01 | `bun test tools/formal-verification/status/alm05.composed.content.test.ts` | **27 pass / 0 fail** (33 expects); all four C9-P0-01 counterexamples refuse; POSITIVE control accepts |
| W1b C9-P0-02 | `bun test …/alm05.composed.receipt.test.ts` | **39 pass / 0 fail** (86 expects); digest-correct content-invalid fixture passes STRUCTURE and is refused by CONTENT; parser never writes the accepted index |
| W1c C9-P0-03 | `bun test …/alm05.source.closure.test.ts` | **GAP FOUND**: closure had ZERO `c10.*` paths; repaired 76 → 85; suite **42 pass / 0 fail** (387 expects); completeness sweep: only the 2 generated `.cs`/`.csproj` outside the closure |
| W1d C9-P0-04 | live producer run `--invocation-root … --run-id c10-live-run1` | real children all exit 0; **16 observation rows**; `sourceDigest da4b86b5…` + runId bound; inferred-`equal` gone; producer controls **5 pass / 0 fail** |
| W2a E:Q05 | `bun test …/alm05c10.e-q05.witness.test.ts` | **8 pass / 0 fail**; 11 Elm tags + deleted/extra/changed controls; real runtime helper/projection; agrees with the actual `Q05_unknown_reason` D row |
| W2b R:Q06b/Q06c | C7 mixed-batch + C10 backgrounded witness | **3 pass / 0 fail** (`executorCalls 1`, refused `rejected_before_execution` beside sibling `executed`) and **1 pass / 0 fail** (started, non-terminal) |
| W2c R:Q09 | C7 receiving + C9 replay-lifecycle | **12 pass / 0 fail**; replay of same ID → 1 row, `distinctCommandTs 1`, `executorStarted 0`, `approvalCallbacks 1`; different toolCallId commits its own row |
| W2d R:Q12 | `bun test …/alm05c8.q-remaining-receiving.test.ts` | **4 pass / 0 fail**; no-escalation observed; owner/objective delivery **unobservable at this seam** (exact residual) |
| W2e R:Q14 | `bun test …/alm05c10.w2e.q14-admitted-unknown-exec.witness.test.ts` | **3 pass / 0 fail**; missing dispatch stamp never converted to not-executed; unknown reason mints no carrier (separate negative); forged `executed` refused |
| W2f R:Q15 | extension witness + webview renderer | **8 pass / 0 fail** (64 expects) both routes; renderer **6 tests passed**; decline/tool-failure/absent/forged text/forged envelope remain ordinary |
| W2g replay | C9 lifecycle + C7 receiving + W2b | **7 pass / 0 fail**; 4 of 5 subclauses recorded as exact residuals with owning seams |
| W4 formal | `dafny verify` ×2, `dafny audit` ×2, incumbent oracle runner, incumbent mutation roster | model **33/0**, oracle **1/0**, audits **0 findings** each, oracle exit **0** with **exactly 13 D rows**, **14/14** intended kills (M14 = `PresentationClassConserved`, 30 verified / 3 errors), `restoredAll true`, model sha unchanged |

Dafny executed: `/run/current-system/sw/bin/dafny` → `/nix/store/hjbzcay8rlj69la10j51x1yz37cipgnv-Dafny-4.11.0/bin/Dafny`, version **4.11.0** (matches pin). Oracle backend `--target py` (incumbent).

## 4. D2 RESIDUALS — exact missing premises

| item | state | missing premise |
| --- | --- | --- |
| c10-native-toolchain (W3) | **BLOCKED** | `nix develop --offline` in tools/formal-verification fails: `attempt to write a readonly database` in `/Volumes/UserData/Users/chistyakov/.cache/nix/fetcher-cache-v4.sqlite`; pinned `node 22` absent (only `/opt/homebrew/bin/node` v26.0.0); `z3` absent from PATH, `VTK_Z3_PATH`/`VTK_DAFNY_VERSION` unset, `/nix/store` enumeration refused by host policy. Pin digests recorded: flake.nix `45dc9b93ea5c1a9abcadb8c9fe4a9ed8d1c6812c495e5329906d61955c65505b`, flake.lock `28f6276bd51d144e5d6e569222361b04cba25ed6ad8b67e7087ed4919408a6a8`. |
| c10-correspondence (W5) | **BLOCKED** | the frozen manifest still declares the seven cells `E:Q05, R:Q06b, R:Q06c, R:Q09, R:Q12, R:Q14, R:Q15` `capture_insufficient`, so 36/36 is unreachable. Delivery improved (W1c closure, W1d producer, W2 witnesses executed) but **no cell was promoted** and no expected model fact was weakened. |
| c10-native-current (W6) | **BLOCKED** | no pinned native environment (above) and no complete 36/36 correspondence ⇒ no genuine accepted native receipt, no accepted index entry, no strict target `CURRENT` for `alm05.typed-policy-refusal`. None was fabricated. |
| c10-seal | **BLOCKED** | requires W5/W6 plus both canonical host gates. |
| `repository-hygiene`, `extension-typecheck` | **NOT RUN** | host `executable_verification` items; no host receipt exists and none is claimed. |

Per-cell disposition is unchanged: 22 keys / 36 required cells; 29 declared comparable, **7 `capture_insufficient`**; no cell claimed as validated semantic equality. `SOURCE_QUALIFIED` is partial only.

## 5. Evidence hygiene

Durable evidence committed under this directory (`w0/`, `w1/`, `w2/`, this report).
Untracked / EXEMPT (generated, deliberately NOT staged, NOT hashed, NOT built trees committed):
`w0/probe-witness-root{,-global}/`, `w1/probe-e2e/`, `w1/probe-producer-root{,2,3,4}/`,
`w1/producer-live-run1/` (the live producer invocation root), `w2/probe-w2e-root/`, `w4/`
(oracle/mutant run outputs incl. generated `oracle-build`), `private/` (unrelated stray tree),
and `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.cs{,.csproj}`
(generated by the failed C# dotnet backend). No secrets, no sensitive payloads, no binaries.

## 6. Exact lawful reopen conditions

1. **W3** — operator provisions the pinned environment so the locked flake evaluates (writable Nix fetcher cache or a pre-provisioned dev shell) exposing Dafny 4.11.0 + Z3 4.16.0 + Node 22 with `VTK_DAFNY_VERSION`, `VTK_Z3_PATH`, `VTK_Z3_VERSION` exported; pins must not be changed.
2. **W4 (native)** — re-run verify/audit/oracle/14 mutants inside that environment and bind the actual solver identity (the local 4.11.0 run here is labelled local evidence, not native-pinned).
3. **W5** — promote a cell ONLY on a real executed boundary that satisfies its original proposition; otherwise leave `capture_insufficient`. R:Q12 additionally requires a separately authorized owner/objective capability (forbidden here).
4. **W6** — run the registered native composed campaign for `alm05.typed-policy-refusal`, publish via the incumbent acceptance mechanism, obtain strict `CURRENT`.
5. **W7** — run both canonical host gates on the final committed subject, then the evidence-only seal.

No successor ACT, push, VSIX, live dogfood run or corpus admission is authorized by this report.
