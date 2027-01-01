# W4 — Focused acceptance and affected executable gates

ACT: `ACT-CLINEMM-WTR-01-C1-AUTHORITY-IDENTITY-ASYNC-AND-LATENCY-CLOSURE-01`
Runner: repo-local `./node_modules/.bin/bun x vitest run --config vitest.config.ts <files>`.

## 1. Acceptance suites (all GREEN)

| suite | result | evidence class |
| --- | --- | --- |
| `wtr01c1.authority-identity-async.witness.test.ts` (R1–R5 discriminators) | 7/7 | REAL_PRODUCTION_SEAM, inert fixtures |
| `wtr01.workspace-toolchain-resolution.families.test.ts` (Q04–Q09) | 21/21 | REAL_PRODUCTION_SEAM, inert fixtures |
| `wtr01.workspace-toolchain-resolution.witness.test.ts` (real managed launch) | 4/4 | REAL_PRODUCTION_SEAM, inert fixtures |
| `wtr01c1.real-tool-identity.witness.test.ts` (installed Node/Bun/Dafny/Z3 + Dafny delegation) | 6/6 | REAL_TOOL_INSTALLED |
| `tdi01.deterministic-toolchain-injection.witness.test.ts` (incumbent conservation) | 8/8 | REAL_PRODUCTION_SEAM |
| Final combined run (5 files) | **46 passed / 0 failed**, exit 0 | |

Conservation additionally verified: `toolchain-readiness-diagnostic.test.ts` 13/13,
`aa0524.context-bound-toolchain-readiness.witness.test.ts` 20/20.

## 2. Pre-existing host failures (NOT regressions)

`command-job-manager.test.ts` fails 18/20 and
`command-job-manager.sandbox-integration.test.ts` fails 2/18 with `spawn_failed`.

These are **pre-existing on this host** and identical in both subjects:

| suite | baseline B (`b98b06a2c`, detached worktree) | corrected C |
| --- | --- | --- |
| `command-job-manager.test.ts` | 18 failed / 20 | 18 failed / 20 |
| `command-job-manager.sandbox-integration.test.ts` | 2 failed / 18 | 2 failed / 18 |

Cause: the host's containment/seatbelt backend is unavailable in this execution
context (`[toolchain-diagnostic] outcome=CONTAINMENT_UNAVAILABLE`), so every real
spawn in those suites yields `spawn_failed`. The counts match exactly between the
untouched baseline and the corrected tree, which is the discriminating evidence
that C1 introduced no regression here.

## 3. Static gates

| gate | outcome |
| --- | --- |
| extension typecheck (`bun x tsc --noEmit -p tsconfig.json`) | **exit 0, 0 errors** |
| lint (`biome lint` over the 8 changed files) | **clean** — 1 error found and fixed (unused `HostToolchainSelection` type import in `workspace-toolchain-resolution.ts`); 2 informational notes remain, no errors |
| format (`biome format` over the 8 changed files) | 4 files reformatted; re-check clean |
| esbuild build gate (`bun esbuild.mjs`) | **ran** — `[watch] build started / [watch] build finished`; produced `dist/extension.js` (58,821,166 bytes), `dist/extension.js.map`, `dist/plugin-runtime/`, `dist/runtime-assets/` |

## 4. Review against R1–R5

| finding | closed by |
| --- | --- |
| R1 authority-before-probe | 7/7 discriminator: unauthorized candidate executes zero times and never enters PATH; approved positive control passes |
| R2 typed refusal, no ambient fallback | typed `workspace-toolchain-unavailable: code=… reason=…` at the real managed call; zero ambient-substitute invocations; `sandboxCleanup` released; `not_configured` leaves env byte-identical |
| R3 exact executable identity | confined per-snapshot facade: the unintended shadow never launches; canonical-target/basename mismatch handled |
| R4 freshness / context isolation | same-revision content edit and in-place executable replacement both invalidate to typed STALE until authorized refresh |
| R5 async single-flight | bounded delayed probe leaves the event loop responsive (31 ticks vs 0 in baseline); stable warm repeats add zero resolutions/probes |
