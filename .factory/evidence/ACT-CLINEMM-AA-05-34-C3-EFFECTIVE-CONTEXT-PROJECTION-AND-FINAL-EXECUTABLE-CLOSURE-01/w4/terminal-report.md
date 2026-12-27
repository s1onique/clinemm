# AA-05-34-C3 — terminal report (bounded executable residual)

ACT: `ACT-CLINEMM-AA-05-34-C3-EFFECTIVE-CONTEXT-PROJECTION-AND-FINAL-EXECUTABLE-CLOSURE-01`
Date: 2026-12-27

## Terminal decision: **D2 — AA05_34_C3_BOUNDED_EXECUTABLE_OR_EFFECTIVENESS_RESIDUAL**

Not D1. W0, W1 (red/green + E01..E09 + A1..A3), the scoped regression selection, the
scoped Biome lint and the source/evidence commit were executed. W2 (paired F01..F07
friction panel) and W3 (Dafny verify/audit, semantic mutants M01..M10+M05b, compiled
strict keyed correspondence and sensitivity controls) were NOT executed and are never
relabelled optional. No D1 claim is made.

## Identity

| Fact | Value |
| --- | --- |
| ENTRY HEAD | `934722f93fa742424f0002b2b16272bbdf4794c2` (clean) |
| ENTRY tree | `49c01a9deaa9dd6918d6e4d8a7e615530ea846a3` |
| COMMIT (source + tests + evidence) | `f560e1d338e0a02b25405823a31ccfc425dd090c` |
| COMMIT tree | `2d2301f59f1042f80584372e5d512788b3f47b6f` |
| Push | none |
| Packaging / VSIX / GUI / dogfood | none |

## Corpus

Frozen 108-row ledger `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`
(MATCH), 103-row AA-05-33 prefix `ab9b04c2fc7496bf7b35df8c9c5d2455e675a20cafe594cb00b84a696437347d`
(MATCH). `CORPUS_DELTA = NONE`, denominator **108**. Nothing rewritten or re-imported.

## Production delta (one file)

`apps/vscode/src/sdk/vscode-runtime-builder.ts`

- NEW `resolveEarlyReadinessContext(labelContext, provider)` — independently reads the
  host-owned `HostExecutionEnvironmentProvider` snapshot; absent/throws/unavailable/empty
  binding ⇒ explicit `effectiveContextUnestablished: true` (bounded
  `UNKNOWN / EFFECTIVE_CONTEXT_UNESTABLISHED`), never a label-only positive.
- `earlyReadinessProjection()` now passes that trusted context (label context +
  independently resolved `effectiveBinding`) to the incumbent consumer.

Conserved: exact-binding comparison in `toolchain-readiness-diagnostic.ts`, the producer,
the native terminal `effectiveContextUnestablished` fail-closed launch, the C1 six-member
roster, and the C2 getter projection.

## Test delta (new witness)

`apps/vscode/src/sdk/aa0534c3.effective-context-projection.witness.test.ts` — 10 tests,
evidence class SYNTHETIC_REAL, driving the REAL producer → provider →
`createVscodeExtraTools` → REAL `AgentRuntime` request assembly and reading the ACTUAL
outgoing `AgentModelRequest.tools` description.

Observed statuses (see `w1/red-green.md` for the full table): matched binding →
`KNOWN_AVAILABLE reason=TRUSTED_OBSERVATION_OBSERVED_AVAILABLE` (exactly one row, before
any command); foreign binding → `UNKNOWN reason=WRONG_EFFECTIVE_CONTEXT`; absent /
unavailable / throwing resolver → `UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED`;
post-registration revocation / disposal / owner / revision change → next real request
`UNKNOWN`; no observation → `UNKNOWN reason=NO_TRUSTED_OBSERVATION`; bound negative →
`KNOWN_UNAVAILABLE`; native terminal consumer after a host positive →
`UNKNOWN reason=EFFECTIVE_CONTEXT_UNESTABLISHED` (fail-closed native launch conserved).

Protocol tool names appeared in the emitted readiness lines only as roster identities
(`bun`, `bunx`, `node`, `npx`, `nix`, `dafny`); no PATH, environment value, absolute
path or raw producer output is emitted, and `effectiveBinding` is an opaque `ee:<n>`
token that is not printed.
