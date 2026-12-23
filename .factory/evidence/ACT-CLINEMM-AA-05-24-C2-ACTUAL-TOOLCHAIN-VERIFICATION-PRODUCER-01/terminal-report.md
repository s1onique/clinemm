# ACT-CLINEMM-AA-05-24-C2-ACTUAL-TOOLCHAIN-VERIFICATION-PRODUCER-01

Disposition: **D1 AA05_24_C2_VERIFICATION_PRODUCER_SOURCE_QUALIFIED**

Epic AA-05 — dogfood developer workloads. Date 2026-12-24.

## What was delivered

The missing real, operator-triggered toolchain verification producer, connected to
the existing C1 host observation provider and the AA-05-24 context-bound readiness
consumer, plus the mandatory C1 (C1–C7) and C2 (V1–V8) Dafny closure.

### Production source

| File | Change |
| --- | --- |
| `apps/vscode/src/sdk/toolchain-verification-producer.ts` | **new** — the bounded verification producer |
| `apps/vscode/src/sdk/vscode-session-host.ts` | session host creates the producer per session, bound to the session's own C1 provider, the host trust fact and the session cwd context; superseded on dispose; `verifyConfiguredToolchain()` entry point |
| `apps/vscode/src/sdk/vscode-run-commands-tool.ts` | shared `resolveToolchainExecutionEnvironment` + `resolveToolchainVerificationContext` (the SAME context labels the AA-05-24 consumer resolves) |
| `apps/vscode/src/sdk/SdkController.ts` | `verifyConfiguredToolchain` pass-through |
| `apps/vscode/src/registry.ts` | `VerifyConfiguredToolchain` command id |
| `apps/vscode/src/extension.ts` | registered command with a modal operator confirmation |
| `apps/vscode/package.json` | command + command-palette entry (no opt-in switch) |

### How a developer initiates verification

1. Open a **trusted** workspace (VS Code workspace trust must be granted).
2. Run the command **“Cline: Verify Configured Toolchain”** (the `VerifyConfiguredToolchain`
   palette entry). A modal confirmation is shown first; the operator must confirm.
3. The producer then performs, for each tool in the CLOSED catalog
   (`bun`, `bunx`, `node`, `npx`), exactly one fixed benign check — the tool's
   own `--version` argv, `shell: false`, no shell text, no arbitrary arguments.
4. Availability is recorded only from that authorized observation:
   - exit 0 **with** the catalog identity evidence → `VERIFIED_AVAILABLE` (recorded)
   - `ENOENT` → `OBSERVED_UNAVAILABLE` (recorded — an authorized observation of absence)
   - non-zero exit → `VERIFICATION_FAILED` (not recorded)
   - exit 0 **without** anchored identity evidence → `VERIFICATION_INCONCLUSIVE(identity_evidence_missing)`
   - timeout / abort → `VERIFICATION_INCONCLUSIVE` (not recorded)
   - refused: `authorization_missing`, `workspace_not_trusted`, `context_unavailable`,
     `context_changed`, `provider_disposed`, `unknown_tool_identity`

### Configuration and authorization prerequisites

- No configuration flags are required. The diagnostic exists by default in dogfood.
- **Workspace trust** is the authorization boundary: an undefined trust fact is
  treated exactly like an untrusted workspace (fail closed).
- The verification capability is an **in-process WeakSet capability** minted only
  by the operator command (`mintOperatorToolchainVerificationAuthorization`); it is
  never serialized and never reachable by a model.
- No PATH mutation, no fallback executable selection, no directory enumeration, no
  package install, no network request.

### Evidence emitted

- Operator-visible report lines: `[toolchain-verification] tool=<tool> outcome=<outcome> reason=<reason>`
  (bounded tokens only — no path, environment value or raw output).
- Model/operator-visible consumer status: `[toolchain-readiness] tool=<tool> readiness=<KNOWN_AVAILABLE|KNOWN_UNAVAILABLE|UNKNOWN> reason=<token> next=<text>`.

## W0 — RED seam

`recordHostObservation` had **zero production callers**: in an ordinary session the
C1 provider had no legitimate data to consume. That is the seam this ACT fills.

## W1 — producer, wiring and witness

`apps/vscode/src/sdk/aa0524c2.actual-verification-producer.witness.test.ts`
— **17/17 passing**. Drives the REAL producer → REAL child-process boundary
(`execFile`, `shell:false`) → REAL disposable fixture → REAL C1 provider →
REAL ordinary runtime construction (`createVscodeExtraTools`) → REAL `run_commands`
→ REAL AA-05-24 consumer. Controlled inputs are supplied only at genuine
boundaries (child environment, workspace-trust fact).

Ablation (necessity): ablating `recordObservation` ⇒ 4 failed / 12 passed;
restored ⇒ 16/16 green (before the observed-rows emitter was added: now 17/17).

## W2 — formal closure

| Receipt | Result |
| --- | --- |
| `dafny verify aa0524.context-bound-toolchain-readiness.dfy` | 41 verified, 0 errors (frozen predecessor, bytes unchanged) |
| `dafny verify aa0524c1.dogfood-readiness-provider.dfy` | 29 verified, 0 errors |
| `dafny verify aa0524c2.actual-verification-producer.dfy` | 42 verified, 0 errors |
| `dafny audit` (predecessor, C1, C2) | 0 findings each |
| Mutants (`aa0524c2.mutants.ts`) | 15/15 rejected at the intended proof obligation; baseline green before and after |
| Correspondence (`aa0524c2.correspondence-check.ts`) | PASS — 9/9 required keys, 0 mismatches, 19 model-only rows declared, 9/9 negative controls detected |

Model digests (frozen in the mutant harness):

- `aa0524c1.dogfood-readiness-provider.dfy` — `ac73f1a59ccb456e5890123cb4cdb86e2bafc52b95519a020a8ad774041f3400`
- `aa0524c2.actual-verification-producer.dfy` — `9b7f5c2ea6ae6365dd27dcf46a85c16b2bc45cf7c3ac96a90f6583c7935bbfca`

### Trusted host / executor / OS boundary (explicit)

Dafny models the producer's *classification* of an invocation result. It cannot
verify the real tool binary, the real `execFile` boundary or native enforcement
merely by modelling its observed result. The trusted boundary is: the OS
`execFile` call with `shell:false` against a closed-catalog identity and a fixed
argv, the host's workspace-trust fact, and the host clock. Everything below that
line — the tool's actual behaviour — is observed, not proved.

## W3 — gates

| Gate | Result |
| --- | --- |
| `bun run verify:repository-hygiene` | PASS |
| `apps/vscode` `tsc --noEmit` | exit 0 (two real type defects in `vscode-session-host.ts` fixed) |
| focused biome lint (7 changed files) | exit 0, no fixes applied |
| Focused regressions | 63/63 (C2 witness 17, C1 provider 13, AA-05-24 diagnostic witness 20, toolchain diagnostic 13) |

Long integrated gates remain **operator-owned and NOT_EXECUTED here**: dogfood
feature conservation, `vscode:prepublish`, full adversarial qualification, VSIX,
packaging/install, LQA, Tart, native enforcement, live replay.

## Operator handoff

The nine corpus keys **N03, N04, N05, N06, P03, P04, Q03, Q04, Q05** keep their
historical outcomes unchanged: readiness is not test completion and no historical
record was rewritten. Occurrence identity and the authoritative denominator are
conserved.

Remaining prerequisite is **installed-runtime verification**, owned by the
operator: bind the exact VSIX/version/digest and actual context, use the operator
command to verify a configured tool, observe current readiness, then ordinarily
authorize a local focused test and independently inspect its genuine outcome.
Until that happens **`LIVE_READINESS` remains UNKNOWN**. No source-only claim is
made that the 69 original commands are admitted or complete.

