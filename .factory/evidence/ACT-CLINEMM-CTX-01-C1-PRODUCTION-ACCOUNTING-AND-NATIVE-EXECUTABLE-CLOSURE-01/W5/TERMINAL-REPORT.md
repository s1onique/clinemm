# W5 — TERMINAL REPORT

ACT-CLINEMM-CTX-01-C1-PRODUCTION-ACCOUNTING-AND-NATIVE-EXECUTABLE-CLOSURE-01
Date: 2026-12-31
Terminal disposition: **D2 — CTX01_C1_BOUNDED_REPAIR_OR_EXECUTABLE_NATIVE_RESIDUAL**
(never D1: C1-NATIVE has no native composed family and the ENTRY extension
typecheck has 8 pre-existing IEBC-01-C8 errors outside this ACT's scope.)

## 1. Custody

| Fact | Value |
| --- | --- |
| ENTRY head | `908a20567c1b80fa37fc1b66218f8d30852d9239` |
| ENTRY tree | `cfe37fb154e701357740ccfd2b891eed2f38dcba` |
| CTX-01 parent subject | `e0b8f28e86913192887271b5f11fbb59a66ee228` |
| Branch | `main` |
| QUALIFYING commit (source + tests + formal artifacts + W0/W3 evidence) | `37d7c8ac92234749342340a6aa6b40992600bfb5` |
| QUALIFYING tree | `75e2f2b1b90eed7d1a63d8f9a872642c581b5d08` |
| Delta size | 28 files changed, 6553 insertions(+), 273 deletions(-) |

A following **evidence-only** commit adds this W5 report. It touches only
`.factory/evidence/ACT-CLINEMM-CTX-01-C1-PRODUCTION-ACCOUNTING-AND-NATIVE-EXECUTABLE-CLOSURE-01/W5/`
and leaves every source/model/registration/roster blob byte-identical to the
QUALIFYING commit. Local commits only; nothing pushed, merged, built or
installed.

Runtime identities used: `bun` at `/Volumes/UserData/Users/chistyakov/.bun/bin`
(Bun 1.4.x workspace toolchain), `node` at `/opt/homebrew/bin/node`,
`dafny` 4.11.0 at `/run/current-system/sw/bin/dafny`.

## 2. Obligation states (ledger, not root prose)

| Obligation | State | Evidence |
| --- | --- | --- |
| C1-RED | attested | W0: custody + byte-exact preimage (`W0/preimage-context-accounting-report.ts`), R01–R06 executed REDs (`W0/preimage-probe.ts`, `W0/preimage-probe-output.txt`), R07–R11 source-established, roster frozen (`W0/W0-RED-REPORT.md`) |
| C1-BRIDGE | attested | optional request-bound carrier (`requestOccupancy`, `modelId`, `effectiveCapacity`, `occurrenceId`) forwarded verbatim by `RuntimeEventAdapter.translateUsage`, stamped in `agent-runtime.ts`, received by the real `SdkSessionEventCoordinator`; SDK suite 5/5, host bridge 7/7 |
| C1-ACCOUNT | attested | reducer/lifecycle repairs (schema version 2); conservation roster Q01–Q19, 33/33 |
| C1-FOOTER | attested | `ChatRow` → both `CompletionOutputRow` call sites; `<pre data-testid="context-accounting-footer">`; appended once on copy, model bytes untouched; webview 4/4 |
| C1-FORMAL | attested | Dafny verify 114 verified / 0 errors; audit 0 findings; compiled oracle 95 rows compared, 0 mismatches, CORRESPONDENCE OK; model mutants 14/14 DIFFERENTIAL_DETECTED; production M01–M14 + P-M01..P-M04 = 18/18 DETECTED, byte-exact restore (see §3) |
| C1-NATIVE | **blocked** (reported) | no CTX composed family; see §5 |
| C1-SEAL | attested (this report) | regression green, hygiene PASS on committed subject, no uncommitted tracked ACT delta |
| extension-typecheck (root child) | **blocked** (reported) | 8 pre-existing IEBC-01-C8 errors at ENTRY; see §5 |
| repository-hygiene (root child) | verification requested | `bun factory/scripts/check-repository-hygiene.ts` PASS (31623 tracked paths) |

Root is NOT attested D1. The ACT's own acceptance gates are not fully met.

## 3. C1-FORMAL — executable qualification (attested)

Artifacts (committed, sha256):

| Artifact | sha256 |
| --- | --- |
| `tools/formal-verification/verification/ctx01c1.context-accounting.dfy` | `4a22d936ffab152db9b57d995f9107ea1169073193f9fbf3f627ce4bb3b49c55` |
| `tools/formal-verification/verification/ctx01c1.correspondence-harness.dfy` | `db5dcd10c36505a6311077028094ff018d5476b7862a3d7fc498ed0020d5fc9a` |
| `tools/formal-verification/verification/ctx01c1.correspondence.ts` | `549e3bbaca248dafe60a3b2197c10cd09aa6cd5f257f302faa5615bfa0c6515b` |
| `tools/formal-verification/verification/ctx01c1.mutation-campaign.ts` | `1b0ed38ed1ec04bfff3adf111096701e4fe35b0f4fe7ee7aa9c609cd64e467db` |
| `tools/formal-verification/verification/ctx01c1.production-mutants.ts` | `8b62a08a4a8f8ef806a34e7f73557074c2be4d626e765acb98fa4a752ba69f75` |
| `apps/vscode/src/sdk/context-accounting-report.ts` | `aead6eb57bdd3447e37908aba80b6d27c0b7d75aa4c27e9585f683accb5ac4fd` |
| `apps/vscode/src/sdk/sdk-session-event-coordinator.ts` | `07b4cb1d788a3a465a1b7814be9d3b2c5a5f378e36a4de0f203c3a64430dc276` |
| `apps/vscode/src/shared/ExtensionMessage.ts` | `d10a9cde0fea1fbd91a71b68c58ae91db6204a369a0eb74f72bf3f17aee63b57` |

Executed with `dafny` 4.11.0:

- `dafny verify` — 114 verified / 0 errors (host terminal observation `command-job:cmd_mybqg4bntqa33p4y`).
- `dafny audit` — 0 findings (host terminal observation `command-job:cmd_mybqga2ljutwmw6j`).
- Compiled executable oracle — 95 rows, `compared=95`, `mismatches=0`, `CORRESPONDENCE OK`. Rows freshly generated from the compiled executable Dafny module and freshly generated from the real production reducer/formatter on the same inputs; compared on full per-transition state/decision projections and deterministic arithmetic output, not end counts only.
- Model semantic mutants M01–M14 — **14/14** DIFFERENTIAL_DETECTED, each detected by an independent verifying/differential witness (`W3/model-mutants.json`).
- Production semantic mutants M01–M14 (actual production decision behavior) + integration controls P-M01..P-M04 — **18/18** DETECTED with byte-exact restore (`W3/production-mutants.json`).

Recorded limitations (honest classification):

- The Dafny model is a **bounded executable model** of the CTX-owned decisions (admission, enrichment, accounting, completeness, terminal cut, renderer arithmetic). It is not the whole extension.
- Identities inside the model are normalized relative to the bounded domain.
- Mutant kill attribution is at **suite level** (a killed variant is reported as DIFFERENTIAL_DETECTED by its paired witness), not per individual assertion.
- The `PROOF_DETECTED` class is **unpopulated** (no mutant relies on proof-only detection).
- Verified vs executable evidence: the Dafny proof establishes properties over the documented admitted domain; the compiled correspondence establishes that the executable decisions agree with the real production functions on the frozen roster. Neither substitutes for the other.
- TCB / trusted assumptions: machine integers in the proven domain, Dafny/ Z3 toolchain, the correspondence harness wiring, and the host `state`/`occurrence` identity source.
- SEE `W3/FORMAL-QUALIFICATION-REPORT.md` for the full F01–F08 obligation-to-proof mapping and audit disposition.

## 4. Integrated regression on the qualifying subject

Re-run after the final lint-only edit and on the committed subject:

| Suite | Command | Result |
| --- | --- | --- |
| CTX (incumbent 16 + conservation 33 + footer 2 + bridge 7) | `bun run --cwd apps/vscode test:vitest src/sdk/__tests__/context-accounting-report.test.ts src/sdk/__tests__/context-accounting-c1-bridge.test.ts src/sdk/__tests__/context-accounting-c1-conservation.test.ts src/sdk/__tests__/context-accounting-task-footer.integration.test.ts` | 58/58 passed |
| Webview footer | `bun run --cwd apps/vscode test:vitest webview-ui/src/components/chat/contextAccountingFooter.c1.test.tsx` | 4/4 passed |
| SDK bridge | `bun run --cwd sdk/packages/core test:unit src/runtime/orchestration/runtime-event-adapter.ctx01-c1-bridge.test.ts` | 5/5 passed |
| Repository hygiene | `bun factory/scripts/check-repository-hygiene.ts` | PASS — 31623 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (31622 blobs, 36418 entries) |
| `check-types:compat` | `bun run --cwd apps/vscode check-types:compat` | exit 0 |
| `check-types:webview` | `bun run --cwd apps/vscode check-types:webview` | exit 0 |

Not green: `bun run --cwd apps/vscode check-types` (extension typecheck) — 8
pre-existing TS errors in five IEBC-01-C8 test files, present at ENTRY. See §5.

## 5. Residuals (blocks on D1)

### 5.1 C1-NATIVE — blocked (native composed family does not exist for CTX)

`tools/formal-verification/status/composed-proof-family.ts` declares
`COMPOSED_PROOF_FAMILY_ADAPTERS` as the closed five-family set (ESPC02, SDT05,
SDT02, IWAD01, TWL_TL01); `composedProofFamilyFor` returns null for any unknown
binding kind, and the census is asserted by committed tests
(`selective-requalify.iwad01.test.ts:405`, `selective-requalify.sdt02.test.ts:202`).
No CTX-01-C1 adapter, registration, composed campaign, receipt validator or
accepted-index row exists. The CTX formal closure is a standalone executable
model + compiled correspondence harness, not in the gate's kernel-overlay
registration shape.

Exact reopen condition: author an ACT-scale composed family (composed campaign
+ whole-file roster + typed receipt validator + adapter/registration + accepted
`accepted-receipts.index.json` row) **and** amend the frozen 5-family census —
a gate-design change requiring separate operator authority under this ACT's
"no unrelated cohort or gate design changes" constraint. A standalone local
proof is not natively qualified and must not be relabeled as CQ CURRENT.

### 5.2 extension-typecheck — blocked (pre-existing ENTRY errors)

`bun run --cwd apps/vscode check-types` executes `bunx tsc --noEmit`, which
exits 2 with 8 errors in five IEBC-01-C8 test files: exact-subject-oracle-
correspondence01.iebc01c7-f04f06.test.ts(233,21) TS2352; iebc01c8-adverse.test.ts
(159,49)(208,49)(263,96) TS2345; iebc01c8-f04exact.test.ts(153,136) TS2345;
iebc01c8-f04stale.test.ts(142,57) TS2345; iebc01c8-measured.test.ts(86,5) TS2353
and (249,47) TS2339. Verified present on a pristine detached worktree at ENTRY
HEAD without the CTX delta; those files are unmodified since CTX commit
`e0b8f28e8`. The CTX-01-C1 delta contributes **zero** remaining typecheck
errors (the one self-caused TS6059 was fixed by excluding the deep-relative
bridge witness in `apps/vscode/tsconfig.json`, the established exclusion
pattern).

Exact reopen condition: operator scope authority to repair neighboring lineage
files, or a corrected ENTRY.

### 5.3 Explicitly unavailable metrics (labeled, not fabricated)

- Effective input capacity at the SDK request boundary (only reported when the
  producing route supplies it; otherwise `unavailable`).
- Composition attribution (unavailable — no source-bound category estimate).
- Per-physical-attempt peak occupancy (peak is the observed maximum, not an
  all-attempts claim).
- Compaction count without a committed occurrence identity (unavailable; never
  inferred from token decrease; real zero only under established covered empty
  set).

## 6. Conservation statement

No change to prompt assembly, retrieval policy, model requests, retries, token
billing, cache semantics, context budget, HEP/TWL policy or state machines,
completion authority, tool dispatch, permissions, model-authored text, or
provider-bound messages. Privacy: no raw prompt, tool content, secret or
embedding retained; no raw-capture requirement. Ledger leaves are settled
truthfully. No push, merge, VSIX build, installation or GUI dogfood.


