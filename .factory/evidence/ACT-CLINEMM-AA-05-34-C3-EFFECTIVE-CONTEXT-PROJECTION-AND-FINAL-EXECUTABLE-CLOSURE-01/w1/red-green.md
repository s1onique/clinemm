# AA-05-34-C3 — W1 effective-context projection at the ACTUAL outgoing model request

ACT: `ACT-CLINEMM-AA-05-34-C3-EFFECTIVE-CONTEXT-PROJECTION-AND-FINAL-EXECUTABLE-CLOSURE-01`

## Reproduced RED (pre-repair, real outgoing request boundary)

New C3 witness: `apps/vscode/src/sdk/aa0534c3.effective-context-projection.witness.test.ts`.
Evidence class SYNTHETIC_REAL. Real composition driven: host-minted operator capability
→ REAL `createToolchainVerificationProducer().verify(...)` → REAL inert fixture `dafny`
(prints `4.11.0`) → REAL `createHostToolchainReadinessObservationProvider`
(`VERIFIED_AVAILABLE`, `recorded: true`) → REAL `createVscodeExtraTools` → REAL
`AgentRuntime` request assembly with a synthetic capturing `AgentModel`. The assertion
reads the ACTUAL outgoing `AgentModelRequest.tools` entry `run_commands.description`
(not a local serialization helper).

Observed RED (exit 1): the description carried

```
[toolchain-readiness] tool=dafny readiness=UNKNOWN reason=WRONG_EFFECTIVE_CONTEXT next=The recorded observation belongs to a different EFFECTIVE execution environment, even if its labels match. ...
```

while the host already held the accepted observation for its own selected effective
binding. `bun/bunx/node/npx/nix` showed `UNKNOWN reason=WRONG_TOOL`.

Cause (read at source): `apps/vscode/src/sdk/vscode-runtime-builder.ts:501-515`
`earlyReadinessProjection()` built a LABEL-ONLY context
(`resolveToolchainVerificationContext(cwd)`) and never resolved the effective binding
from the same host-owned `toolchainExecutionEnvironmentProvider` that
`toolchain-verification-producer.ts` recorded the observation against
(`boundHostContext.effectiveBinding`), while `toolchain-readiness-diagnostic.ts:490-504`
compares the bindings EXACTLY (else `UNKNOWN / WRONG_EFFECTIVE_CONTEXT`).

## Smallest repair (consumer invariant untouched)

`apps/vscode/src/sdk/vscode-runtime-builder.ts` only:

- added module-level `resolveEarlyReadinessContext(labelContext, provider)` — it reads
  the host-owned `HostExecutionEnvironmentProvider`'s memoised frozen snapshot
  INDEPENDENTLY at read time. Absent provider / throwing resolver / `unavailable`
  outcome / empty binding ⇒ `{ ...labelContext, effectiveContextUnestablished: true }`,
  i.e. a bounded `UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED` — never a label-only
  promotion of an old observation. No caching of a formatted positive, no copy of a
  binding out of a producer result, no new probe, no subprocess, no grant, no dispatch.
- `earlyReadinessProjection()` now passes that trusted context into the incumbent
  `deriveContextBoundToolchainReadiness` + `formatToolchainReadinessStatusLines`.

Unchanged: `toolchain-readiness-diagnostic.ts` exact binding comparison (the intentional
consumer invariant), `toolchain-verification-producer.ts`, the native terminal
`effectiveContextUnestablished` fail-closed launch, the C1 six-member roster.

## GREEN (exit 0)

C3 witness E-panel — 10 tests pass (plus C2 witness 1 test): 2 files / 11 tests passed.

| Key | Scenario / context change | Observed outgoing-request status |
| --- | --- | --- |
| E01 | accepted dafny observation + independently resolved same binding (fresh) | `KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE`, exactly one row, before any command |
| E02 | same labels, DIFFERENT resolved provider binding | `UNKNOWN reason=WRONG_EFFECTIVE_CONTEXT` |
| E03 | effective-context provider ABSENT | `UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED`, no label-only positive |
| E03b | provider UNAVAILABLE and a THROWING resolver | `UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED` (resolver actually invoked) |
| E04 | revocation (`revokeOwner`) / disposal (`dispose`) AFTER registration | next real request `UNKNOWN` (the pre-revocation request was `KNOWN_AVAILABLE`) |
| E05 | `replaceOwner` and an injected configuration-revision change | next real request `UNKNOWN` |
| E06 | no accepted observation; malformed version fixture (`recorded=false`) | `UNKNOWN reason=NO_TRUSTED_OBSERVATION`; malformed evidence never promotes |
| E07 | repeated real outgoing requests | same `KNOWN_AVAILABLE`, exactly one row per identity, ZERO new fixture probes (measured invocation count unchanged) |
| E08 | accepted host-selected positive, then the REAL native terminal consumer | `readiness=UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED` — no host promotion |
| E09 | bound trusted NEGATIVE observation | `KNOWN_UNAVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_UNAVAILABLE` |

E08 drives the real `run_commands` foreground path (`createVscodeExtraTools` →
`tool.execute` with an inert receiving terminal whose completion is exit 1; the additive
readiness lines are only appended on the non-zero exit branch at
`vscode-run-commands-tool.ts:1075-1099`). No production change was made for E08.

Run command (bun invoked by absolute path; vitest rooted at `apps/vscode`):

```
/Volumes/UserData/Users/chistyakov/.bun/bin/bun x vitest run \
  --root <checkout>/apps/vscode --config vitest.config.ts \
  src/sdk/aa0534c3.effective-context-projection.witness.test.ts \
  src/sdk/aa0534c2.early-readiness-delivery.witness.test.ts
```

## Mandatory ablations (real site, before/after/restore digests)

Baseline digests (pre-ablation):
`vscode-runtime-builder.ts` = `0378b0e6f819300880d0c7970f94426964ce2227f032a2ce78323177cc39c05f`,
`vscode-run-commands-tool.ts` = `856f62637418ed906a5f3abfd5bcb4c9168fb81e155bed7f104c76688fb0cbf9`,
C3 witness = `278b078959fde50748f9e8801cd46d7fe178782c2ab9ed227b95086086108f25`.

| Ablation | Exact change at the real site | Observed discriminator | Restore |
| --- | --- | --- | --- |
| A1 membership necessity | `TOOLCHAIN_READINESS_REQUIRED_TOOLS` minus `"dafny"` | aa0534c1 2/16 FAILED (no `tool=dafny` row) + all 10 C3 panel tests FAILED; no added member/check appeared | digest `856f6263…` restored |
| A2 early-delivery edge omission | property getter `get: () => baseDescription` (no projection) | 11/11 FAILED — C2 + all C3 statuses; the ACTUAL outgoing request carries NO status before discovery | digest `0378b0e6…` restored |
| A3 resolved effective binding omitted at the exact projection call | `const context = resolveToolchainVerificationContext(projectionCwd)` | 8/10 FAILED — E01 became `UNKNOWN reason=WRONG_EFFECTIVE_CONTEXT` (E02/E06 still pass: their expected answer is UNKNOWN) | digest `0378b0e6…` restored |

Restored baseline re-verified GREEN: aa0534c1 (16) + aa0534c2 (1) + aa0534c3 (10) =
**27 passed**, exit 0. No deliberately failing test file was left behind.
