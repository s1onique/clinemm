# ACT-CLINEMM-MINIMAX-REASONING-GOVERNANCE-01 — W5 Conservation and Adversarial Qualification

ENTRY_HEAD: `31c1b59a614464e8951fe3f48c8f05a29cb791a1`

**Production delta: NONE.** No tracked source file was changed by this ACT.
`git status --porcelain=v1` shows only UNTRACKED additions: this evidence
directory and two TEST/qualification artifacts. `git diff --stat HEAD -- '*.ts'
'*.tsx' '*.proto' '*.json'` is EMPTY. Every conservation invariant is therefore
conserved *by construction*; the executable assertions below confirm that the
neighbouring behaviour still holds on the qualified subject.

## Dependency-tree integrity (required before any failure is called pre-existing)

The workspace had NO installed dependencies at ENTRY_HEAD, and the initial
`bun install` drifted `bun.lock`. To eliminate that variable:

1. `bun.lock` was RESTORED to ENTRY_HEAD (`git checkout bun.lock`).
2. `bun install --ignore-scripts --frozen-lockfile` reported
   `Checked 2489 installs across 2619 packages (no changes)` — the installed
   tree is now the ENTRY_HEAD lockfile exactly.
3. `git status --porcelain=v1` is clean of tracked modifications.
4. The llms suite failures were RE-RUN under the frozen lockfile and REPRODUCE
   identically — proving they are not caused by dependency drift.

(`--ignore-scripts` is required because `better-sqlite3` native builds fail on
this host: no Xcode CLT, unwritable `$HOME` build caches. That module is not
on the MiniMax reasoning path.)

## Executable conservation results

| Invariant | Assertion | Result |
|---|---|---|
| C01 | Qwen request-scoped reasoning budget unchanged | `pck-qwen-inference-policy.resolver01.test.ts` (16) + `pck-qwen-inference-policy.transport01.test.ts` (8) PASS — "the optimized request carries ALL FOUR policy parameters on the wire" |
| C02 | Existing Qwen PCK behavior unchanged | 42 files / 412 tests PASS in `sdk/packages/core` (`src/services/llms` + `src/extensions/context/precompaction-knowledge-checkpoint`), incl. `pck-default-off-equivalence`, `pck-conservation-ablation`, `pck-generation-eligibility`, `pck-physical-request-cardinality` |
| C03 | DeepSeek reasoning serialization unchanged | `src/providers/routing/provider-options.test.ts` PASS within the 7-file / 362-test conservation batch |
| C04 | Non-M3.1 MiniMax behavior unchanged | `minimax-m31-unregistered01` (4), `minimax-low-default-output01` (10, incl. "another MiniMax model keeps the EXISTING default"), `minimax-reasoning-wire01` PASS; M3 keeps `thinking:{type:"adaptive"}` / `{type:"disabled"}` and is NOT given the M3.1 effort ladder |
| C05 | Unqualified custom endpoints unchanged | No production change to capability resolution; `minimax-m31-unregistered01` PASS |
| C06 | System prompts unchanged | No production change; the live harness used its OWN synthetic prompts only |
| C07 | Message and tool schemas unchanged | No production change; the live harness declared its own synthetic tool schemas |
| C08 | Thinking-block replay semantics unchanged | `sdk/packages/agents` `provider-reasoning-continuity-runtime.test.ts` (15) and `agent-runtime.output-exhaustion-recovery-lifecycle01.test.ts` (17) PASS |
| C09 | Retry cardinality unchanged | `minimax-m31-reasoning-matrix-wire01.test.ts` M6 PASS — the all-empty-turn retry produces >1 attempt and EVERY attempt re-serializes the SAME effort; PCK retry-cardinality suites PASS |
| C10 | Compaction behavior unchanged | `sdk/packages/core` compaction/PCK suites PASS (42 files) |
| C11 | TWL semantics unchanged | No production change; no TWL file touched (`git diff` empty) |
| C12 | Total output ceiling not silently reduced | The live arms all carried `wireOutputTokenLimit: 32768`; the production LOW default of 8192 is unchanged (`minimax-low-default-output01` D1/D2/D3 PASS) |
| C13 | No credential or private-reasoning export | EXECUTABLE SCAN: the dogfood MiniMax credential was searched for across the whole evidence directory — ABSENT. No raw reasoning text, prompts, conversation messages or tool arguments are stored; only the allowlisted control projection and aggregate metrics |
| C14 | Unknown/unsupported effort not misrepresented | W1 M3 PASS — an explicit `None` is REJECTED before transport, never downgraded; M2 PASS — an unspecified effort OMITS the control rather than claiming "disabled"; no unsupported value is translated to maximum |

## Test and typecheck gates (A13)

| Gate | Result |
|---|---|
| `sdk/packages/llms` full suite | 93 files: 85 passed, 5 skipped, **3 failed**; 1331 tests: 1320 passed, 5 skipped, **6 failed** — the 3 files are PRE-EXISTING failures (see below) |
| `sdk/packages/llms` conservation batch (DeepSeek + MiniMax neighbours + new matrix) | 7 files / 362 tests PASS |
| `sdk/packages/core` (`src/services/llms` + PCK) | 42 files / 412 tests PASS |
| `sdk/packages/agents` (reasoning continuity + exhaustion lifecycle) | 2 files / 32 tests PASS; 1 file / 4 tests PRE-EXISTING failure (see below) |
| `sdk/packages/llms` typecheck (`tsc -p tsconfig.dev.json --noEmit`) | exit 0, CLEAN |
| `sdk/packages/core` typecheck | 6 diagnostics, ALL in files unmodified by this ACT (pre-existing baseline) |

### Pre-existing failures (NOT ACT-owned) — with evidence

Every failing file is **unmodified** relative to ENTRY_HEAD
(`git diff --stat HEAD -- <file>` is empty for each), and the failures
reproduce under the frozen ENTRY_HEAD lockfile:

- `sdk/packages/llms/src/providers/ai-sdk.test.ts` (4): "maps provider
  reasoning tokens to reasoningTokenCount" and 3 siblings — expected `17`,
  received `undefined`.
- `sdk/packages/llms/src/providers/vendors/community.process-hygiene.test.ts` (1)
  and `community.process-hygiene-failure.test.ts` (1): SAP provider process
  hygiene.
- `sdk/packages/agents/src/agent-runtime.minimax-reasoning-trace01.test.ts` (4):
  D4/D4b/D4c/D5 MiniMax reasoning-trace witnesses — the AI SDK emits
  "unsupported reasoning metadata" for `minimax / MiniMax-M3.1-Flash`.

Core typecheck diagnostics (all in unmodified files):
`cline-account-feature-flags.ts` (unresolved `@cline/core/...posthog` alias),
`reasoning-default-none-semantics01.test.ts` (spread of a non-object),
`recovery-output-override-wire.amendment01.test.ts` (3x tuple index),
`shared/src/runtime/prefix-forensics-analyzer.ts` (`.ts` import extension).

**ACT-owned diagnostic failures: ZERO.**

### SUCCESSOR RECOMMENDATION (recorded, not implemented — out of scope)

The pre-existing `agent-runtime.minimax-reasoning-trace01.test.ts` D4/D4b/D4c/D5
failures concern MiniMax **reasoning-metadata observability** (the AI SDK
reports "unsupported reasoning metadata" for `MiniMax-M3.1-Flash`), which is
adjacent to but NOT the native reasoning-effort control this ACT qualified.
This ACT's own measurement therefore did NOT rely on the gateway's
`reasoningTokenCount`; it used the PROVIDER'S OWN accounting read directly from
the raw SSE bytes (streamed `thinking_delta` bytes and
`output_tokens_details.thinking_tokens`). A successor ACT should qualify
MiniMax reasoning-metadata telemetry separately. It is NOT a reason to change
the reasoning-effort control.

