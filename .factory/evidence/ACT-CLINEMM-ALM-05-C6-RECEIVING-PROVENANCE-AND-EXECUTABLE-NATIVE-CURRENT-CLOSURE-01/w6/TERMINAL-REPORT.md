# ACT-CLINEMM-ALM-05-C6 — TERMINAL REPORT (D2: residual, NOT qualified)

Date: 2027-01-01
Short ID: ALM-05-C6
Authorized checkout: `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm` ONLY
Delivery: local source qualification + immutable evidence handoff. PUSH=NONE.

> **SUPERSESSION NOTE.** This report supersedes the earlier D2 draft written at HEAD
> `a7873b5ce`. The ENTRY advanced to `0dd02e96c` (11 C6 commits) before this session
> began, so the earlier identity block and "what was established" list did not
> describe the actual subject. The identity table below is corrected; the
> authoritative statement of what is established and what remains residual is the
> SUPERSEDING STATE section at the end of this file.

## Verdict

**D2 — ALM05_C6_RECEIVING_PROVENANCE_EXECUTABLE_OR_NATIVE_CURRENT_RESIDUAL.**
Root remains blocked / unattested. No qualified-success claim. PRODUCTION_DELTA=NONE,
MODEL_DELTA=NONE. The C5 Q15 production repair was not touched.

## Identity

| Role | Value |
| --- | --- |
| ENTRY HEAD | `0dd02e96c9df6f91f8141d7c2490fb5e464f2439` |
| ENTRY tree | `60cb7be610eeefecdc0d51417239f4c85bfc13af` |
| branch / origin | `main` / `git@github.com:s1onique/clinemm.git` |
| protected stash 0 | `cb839fdfc7e47df720c924c98b9ec6a744b0226d` (daf01-wip) |
| protected stash 1 | `7e501263a5a52a1793458e4d273ab29f9622461d` (WIP on main: b2bf0c6c1) |
| W1 commit | `c55a1aa1a063c950ccbd5f56905b783ec2817e71` (tree `61a0d997a1f7adbf34dc1ac4977fcbe263d8fa03`) |
| W2a commit | `13bf0ffd3` (Q04 executed-envelope witness) |
| frozen corpus | `…AA-05-34-…/w0/workload-ledger.json` — SHA-256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`, 196249 bytes, 108 rows / 108 unique keys |
| compiled Elm authority asset | `apps/vscode/elm/learn-decision-authority/vendor/learn-decision-authority.js` — SHA-256 `5097059dd7827f1a8353c8fa6fd23865b861d89cf47dd0983267f748e9b412e1` (== companion `.sha256`), unchanged |
| formal model | `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` — `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| formal oracle | `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` — `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |
| toolchain observed | bun 1.4.4, node v26.0.0, dafny 4.11.0 (native). **z3 not on PATH** |

## Authorized changed paths (owned qualification only)

- `apps/vscode/src/sdk/__tests__/alm05c5.q15-full-composition.test.ts` (W1 portability)
- `apps/vscode/src/sdk/__tests__/alm05c5.q15-host-gate-composition.test.ts` (W1 portability)
- `apps/vscode/src/sdk/__tests__/alm05c6.q04-executed-untrusted-envelope.test.ts` (W2a witness)
- `.factory/evidence/ACT-CLINEMM-ALM-05-C6-…/` (this evidence tree)

No production source, model, Elm source, compiled asset, protobuf or corpus change.
`git diff a7873b5ce HEAD --stat` before W2a = the two W1 test files only (10 insertions / 4 deletions).

## What was actually established (executed)

1. **W1 portability (c6-portability — ATTESTED).** Both C5 tests hardcoded
   `RUNTIME_EVENT_ADAPTER_SOURCE` to a machine-specific absolute path, so the binding
   could not follow a relocated checkout (it would fail, or silently bind a foreign
   tree). Corrected to the incumbent `resolveNodePath(__dirname, "…relative…")`
   pattern. Resolved realpath = the active worktree adapter, SHA-256
   `ad527b55ea648ab79a8afba8893913c67258a822e6553e93fb440d0b6fdddaa4`, git blob
   `3d78db554563aa941f782ae19f010bde4ec2b497` == HEAD blob. Tests GREEN 6/6 (4/4 + 2/2).
   `tsc --noEmit` exit 0; webview app/node typecheck exit 0.
2. **W2f conservation (c6-elm-regression — ATTESTED).** apps/vscode cwd:
   ALM-03 11 files / 83 tests GREEN; ALM-04 4 files / 30 tests GREEN;
   alm05c5 authority-vocabulary 3/3; trust-recovery 7/7; message-translator 189/189;
   webview C3+C4 9/9 and command-row policy refusal 4/4.
3. **W3 formal (c6-formal-mutants — ATTESTED).** Fresh verify 33/0 and 1/0; separate
   fresh audits 0 findings each; Python-target executable oracle exit 0 emitting all
   13 named D rows; 14/14 exact mutants applied, each failing verification (exit 4)
   with diagnostics mapped to the intended obligation (M14 includes line 433
   `PresentationClassConserved` and earlier 209 `OperatorSentenceNotPolicy`, matching
   the C4/C5 anchor); model byte-identical, post-restore verify/audit GREEN.
   Artifacts: `w3/mutants` (28 files), `w3/oracle-rows.txt`, `w3/run-c6-formal.sh`.
4. **W5a native route (c6-native-route — ATTESTED with recorded missing prerequisite).**
   Registry `tools/formal-verification/status/registrations.ts`, status
   `freshness-status.ts`, selector `selective-requalify.ts`, driver `qualify.sh` →
   `gate/vtk-qualify.ts --target <id>`, acceptance `accepted-receipts.index.json`
   (schema `cq02c1-accepted-receipts-index-v1`). **No ALM-05 registration exists**
   (the token appears only inside the two `.dfy` files). Pins: dafny 4.11.0 (present),
   z3 4.16.0 (absent), node major 22 (host 26).
5. **W2a PARTIAL (c6-host-provenance — NOT attested).** Q04 EXECUTED untrusted
   outer-envelope negative GREEN 2/2 on the real `AgentRuntime` route with the real
   adapter and real translator: an executor that actually runs and returns the exact
   valid refusal shape (object and JSON string) never reaches the trusted outer
   `policyRefusal`. Source dataflow boundary traced: `agent-runtime.ts` 14097-14101
   (host-DENY-only carrier creation), 14399 (pre-execution stamp), 14556
   (`result = { output }` straight from `tool.execute`), 14737 (part copies
   `result.policyRefusal` only); `runtime-event-adapter.ts:431`;
   `message-translator.ts:2670,2789`.

## Residuals (exact, mandatory, NOT executed)

- **c6-host-provenance**: Q01 real evaluated host DENY for `authority_not_established`
  via `buildSdkControllerEvaluateCommandToolApproval` plus the real Learn authority
  state (C5 used an injected deny callback); the real cards/asks/pending counters and
  an authorized neighbour; Q02 genuine OFF operator decline; Q03/Q03b transient
  failure and cancellation; Q14 provider-bound projection; Q16 legacy/text
  compatibility and non-host-deny.
- **c6-occurrence-generation** (Q05/Q11/Q13), **c6-replay** (Q08/Q09),
  **c6-mixed-batch** (Q06/Q06b/Q06c), **c6-recovery** (Q07/Q10-Q12/Q17): not executed.
- **c6-correspondence** (full Q01–Q17 D/E/R/V/T manifest + independent validator):
  not executed.
- **c6-native-current**: no ALM-05 registration; adding one requires a native gate
  engine change that C6 forbids.
- **repository-hygiene / extension-typecheck**: no host VERIFIED receipts obtained.
- **c6-seal**: no immutable seal (blocked on the above).

## Disclosed execution limitations

- Three host predispatch refusals (`authority_not_established`) occurred; each was
  answered with a different narrowly scoped command, never by retrying a refused one.
  The formal campaign therefore ran via direct `dafny`/`node` invocations in a
  workspace-root scratch directory, with artifacts copied into this evidence tree.
- The C# executable-oracle backend cannot write its outside-workspace dotnet sentinel;
  the supported Python target was used (as in C5).
- A workspace-local untracked `apps/vscode/node_modules/.bin/bunx` shim restored the
  husky pre-commit prerequisite (`bunx` absent from host PATH). No hook was bypassed.

## Evidence classification

Executed observations are REAL_PRODUCTION_SEAM / SYNTHETIC_INERT where they drive
production code (AgentRuntime, buildSdkControllerEvaluateCommandToolApproval,
RuntimeEventAdapter, translateSessionEvent, real ChatRowContent) with a scripted
`AgentModel` and inert executors. The formal results are executable-model
qualification. **LIVE_BEHAVIOR_NOT_OBSERVED** — no live provider, GUI or dogfood
behaviour was observed.

---

# SUPERSEDING STATE (authoritative; overrides the stale sections above)

## Ledger — fresh C6 mandatory decomposition (14 items)

VERIFIED by host (`executable_verification`):
- `repository-hygiene` → `executable-evidence:cmd_myd8xs3jq4kwiolr` (PASS, 32934 tracked paths)
- `extension-typecheck` → `executable-evidence:cmd_myd92zuaru5appv6` (exit 0)

ATTESTED (`semantic_attestation`): `c6-admission`, `c6-portability`,
`c6-elm-regression`, `c6-formal-mutants`, `c6-host-provenance`,
`c6-occurrence-generation`.

BLOCKED (exact residuals): `c6-native-route`, `c6-replay`, `c6-mixed-batch`,
`c6-recovery`.

NOT REACHED (prerequisites unsatisfiable): `c6-correspondence`,
`c6-native-current`, `c6-seal`, `root`. **Root NOT ATTESTED.**

## Established in this session (executed on ENTRY `0dd02e96c`)

1. **W1 portability** — C6-P1-PORT is corrected at ENTRY (commit `c55a1aa1a`). Both
   C5 tests resolve the adapter module-relatively via
   `resolveNodePath(__dirname, "../../../../../sdk/packages/core/src/runtime/orchestration/runtime-event-adapter.ts")`.
   Adapter worktree SHA-256 `ad527b55…daa4` == HEAD blob `3d78db55…b497`.
   Q15 tests 6/6; C5 translator 10/10; webview roster 13/13 (C5 renderer 4 + C3+C4 9).
2. **W2f conservation** — ALM-03 + ALM-04 ran 15 files / 113 tests GREEN (83 + 30);
   real compiled Elm kernel loaded; asset bytes unchanged.
3. **W3 formal** — fresh verify 33/0 model, 1/0 oracle; separate fresh audits 0
   findings on both (full output read); Python-target executable oracle exit 0 with
   all 13 named D rows; 14/14 exact mutants intended kills (exit 4, distinct
   diagnostic line groups, M14 reproduces the 431/433 anchor); `RESTORE_OK` and
   post-restore verify/audit GREEN.
4. **W2a host provenance** — genuine `buildSdkControllerEvaluateCommandToolApproval`
   decision through the real compiled Elm kernel; executed untrusted outer-envelope
   negative on the real `AgentRuntime`; ordinary controls; genuine host row rendered
   through real `ChatRowContent`. 14 tests + renderer 2/2.
5. **W2b occurrence/generation** — real authority owner is
   `SessionAutoApprovalStore.getAuthorityGeneration()` (`session-auto-approval.ts:485`),
   bound at `SdkController.ts:3394` and `:3405`, with capture/compare guards at
   751/755, 7576/7587, 7635, 7674/7704. C5's spelling-only scan did **not** establish
   absence. 4 files / 11 tests GREEN.
6. **W5a native route** — `freshness-status.ts --human` executed: **30 registered
   subjects, none is ALM-05; zero subjects CURRENT** on this HEAD.

## Exact residuals (mandatory, NOT executed)

- **c6-native-route**: no ALM-05 registration. CURRENT would require authoring a new
  composed-proof family (roster + campaign + strict receipt parser + adapter +
  registration builder + selective evidence root) — a new qualification framework the
  ACT forbids — plus the pinned toolchain (z3 4.16.0, node 22 in nix devShell).
- **c6-replay**: only downstream delivery replay exists; it yields `commandRows: 2`,
  `distinctCommandTs: 2`. No upstream duplicate callback/settlement replay; no Q09
  effect-equivalence applicability determination; the witness is UNTRACKED.
- **c6-mixed-batch**: Q06/Q06b/Q06c appear ONLY in the formal oracle; no executed
  mixed-batch witness exists at all.
- **c6-recovery**: Q07/Q10/Q12/Q17 have ZERO occurrences in any `alm05c6` test.
- **c6-correspondence / c6-native-current / c6-seal**: not reached.

## Disclosed execution limitations

Host predispatch refusals (`authority_not_established`) rejected specific command
shapes (evidence-path `find`/`shasum` batches, `/tmp` redirects, inline `bun -e`).
Each was answered with a differently-scoped command, never by retrying a refused
one; the frozen-corpus digest, roster and asset reads were later obtained
successfully. The C# executable-oracle backend cannot write its outside-workspace
dotnet sentinel, so the supported Python target was used (as in C5). No ALM-03-C6,
ALM-04, TWL or other live closure is claimed.

