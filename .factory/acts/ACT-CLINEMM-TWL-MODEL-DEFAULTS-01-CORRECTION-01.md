# ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01

**Primary epistemic purpose:** `ACTIVATION-AUTHORITY-CONSERVATION` (no TWL semantics change)

**Authorization:** operator ACT, `main` @ `fe133f52835e3c34e7bb23a399a1ae9a10f1de42` (REVIEWED_HEAD)

**Verdict:** `PASS_MODEL_DEFAULT_ACTIVATION_AUTHORITY_CONSERVED`
(source + connected-lifecycle GREEN; live operator qualification handed off)

> **Scope discipline.** REC-06 stays CLOSED. Nothing here touches TWL correctness,
> quantum accounting, scheduling, the Elm kernel, assurance classes or permission
> infrastructure. The change conserves ONE execution-activation decision across the
> existing session lifecycle.

---

## 1. Problem (measured, not inferred)

`ACT-CLINEMM-TWL-MODEL-DEFAULTS-01` introduced a resolution authority for two
independent activation settings. Its HANDOFF between the resolution seams was not
conserved:

| Seam | Behaviour before this correction |
| --- | --- |
| `cline-session-factory.buildSessionConfig` | resolved a policy, CONSUMED it for the TWL attachment + R2 mutual-exclusion decision, and bound it only afterwards |
| `sdk-task-start-coordinator.initTask` | resolved a SECOND policy and discarded the value returned by `bindSessionExecutionPolicy` |
| `attachTaskWorkLedgerForStartedSession` | preferred the PREVIOUSLY BOUND policy (`peek ?? resolve`) over the activation's own configuration |
| `bindSessionExecutionPolicy` | first-binding-wins, so an activation that established nothing (PLAN mode / a start that never reached the boundary) permanently outvoted every later activation of that session id |

Consequence, reproduced through the REAL production PLAN-to-ACT transition
(`sdk-mode-coordinator` rebuilds the same session id and passes it INTO the config
builder): a session planned under `MiniMax-M3.1-Flash` (model default TWL ON) and
then executed under a model that resolves TWL OFF attached the ledger from the
STALE decision **while** the built config carried `boundedObjectivePolicy` — two
mutually exclusive recovery architectures for one execution activation.

## 2. W0 — reconnaissance (what the production lifecycle actually does)

| Surface | Finding |
| --- | --- |
| `sdk-mode-coordinator` (PLAN↔ACT) | rebuilds the SAME session id, calls `sessionConfigBuilder.build({ cwd, mode, sessionId: oldSessionId })`, sets `config.sessionId`, then `replaceActiveSession` → `prepareStartSessionInput` → the TWL identity boundary. This is the production path that hands an EXISTING id to the config builder, so it is where a stale decision becomes visible. |
| provider-change / terminal-mode / MCP / auto-approval / config-change coordinators | also rebuild via `replaceActiveSession` (same id) — a mid-session model/provider change must NOT re-decide an established authority. |
| `sdk-session-lifecycle.updateSessionModel` | applies to the RUNNING session and never rebuilds the config, so a model switch does not itself re-resolve the policy. |
| `reinitExistingTaskFromId` (resume) | builds the config WITHOUT the session id and without a prompt. |
| PLAN activation | resolves a decision and BINDS it (the coordinator is mode-agnostic) but owns no execution quantum, so it never establishes authority — and it used to consume the objective handoff the later ACT activation needs. |
| durable ledger (`SidecarTWLSnapshotStore`) | inspected independently of the switches; a restored ledger keeps its persisted completion policy. |
| authority-established boundary | the ACT activation's identity boundary (`attachTaskWorkLedgerForStartedSession`). PLAN configuration is NOT an established ACT execution authority. |

## 3. W1 — RED discriminator (connected activation evidence)

`apps/vscode/src/sdk/__tests__/task-work-ledger.activation-authority.correction01.test.ts`
exercises the REAL `buildSessionConfig` → REAL `SdkTaskStartCoordinator.initTask` →
REAL `attachTaskWorkLedgerForStartedSession` chain (its `startNewSession` fixture
performs exactly what `VscodeSessionHost.prepareStartSessionInput` does), plus the
REAL durable sidecar. No resolver-only substitution.

Measured at REVIEWED_HEAD (correction absent), with `CLINE_BOUNDED_OBJECTIVE_DOGFOOD=1`:

| # | Scenario | R2 seam | Boundary seam | R2 | TWL | Reachable? |
| --- | --- | --- | --- | --- | --- | --- |
| A | previously bound ON (PLAN, minimax) → ACT resolves OFF (incumbent), no durable ledger, objective supplied | OFF → R2 ATTACHED | stale ON → TWL ATTACHED | present | attached | **YES (P0)** |
| B | previously bound OFF (PLAN, incumbent) → ACT resolves ON (minimax) | stale OFF → R2 kept | stale OFF → no TWL | present | none | YES — the model default was silently not applied |
| C | same TWL setting, conflicting semantic-attestation setting | ON | stale ON | — | no TWL attached | YES |
| D | pending decision at the 128-entry capacity boundary | — | re-resolved | — | no TWL attached | YES |
| E | PLAN-to-ACT, same model | — | stale | present | no TWL attached | YES |

Only scenario **A** is a *coexistence* violation (R2 and TWL both own one
activation); B–E are missing-handoff / ignored-decision failures with the same root
cause — each was recorded from the boundary outcome (`attached === false` while the
activation's own configuration asked for the ledger). Witnesses A–E fail at
REVIEWED_HEAD (`5 failed | 3 passed`, the three passing being E′ and the two
controls).



## 4. W2 — the bounded correction

One resolved activation decision, carried by the EXISTING session-keyed handoff,
with an explicit lifecycle state — **not** a second registry:

- `activation-policy.ts`: one record per session id with `pending | settled`.
  `bindSessionExecutionPolicy` REPLACES an unestablished (`pending`) decision and
  CONSERVES an established (`settled`) one, returning the policy IN FORCE.
  `settleSessionExecutionPolicy` consumes the pending decision at the ACT identity
  boundary and marks the session's authority established. Capacity eviction never
  discards a pending decision (`evictForCapacity`).
- `cline-session-factory.ts`: binds BEFORE consuming, and consumes the policy in force
  for the TWL attachment AND the R2 mutual-exclusion decision. A
  requested-but-objective-less build returns `{ pending: true }` instead of `null`, so
  R2 cannot run beside a ledger the boundary may still initialize from the retained
  handoff.
- `sdk-task-start-coordinator.ts`: binds, then acts on the RETURNED policy. The
  objective handoff is registered for EVERY activation (the task text is an ACTIVATION
  fact; gating it on one activation's policy is what starved the next activation).
- `session-host.ts` identity boundary: PLAN mode RETAINS both the pending decision and
  the objective handoff (no execution quantum exists); an ACT activation settles the
  decision and uses it for BOTH settings (attachment + completion policy). No seam
  re-resolves after the authoritative decision.

Conserved without change: durable TWL authority and its persisted completion policy,
R2/TWL exclusion, fail-closed initialization, PLAN-mode behaviour, tool registration,
`beforeModel` instruction delivery, environment precedence and the exact-identity
model defaults. No new subsystem, scheduler, reducer, Elm change or global environment
mutation.

## 5. W3 — conservation controls (all GREEN)

| Control | Witness |
| --- | --- |
| all four MiniMax routings activate; full M3 and other models unchanged | control test in the correction witness file |
| explicit environment enable/disable still effective | `model-defaults01` W1 witnesses (unchanged) |
| semantic authorization independent | `model-defaults01` E + correction witness C |
| fresh ACT and PLAN-to-ACT with differing model selections | correction witnesses B, D, E, E′ |
| durable authority + committed completion policy conserved | correction witness E′, `model-defaults01` F |
| incumbent ACT session not given a replacement authority by a later rebuild | correction witness F |
| R2 and TWL never coexist | `expectOneRecoveryArchitecture` on every witness |
| required initialization failure stays fail-closed | `{ pending: true }` in the factory + the `requested_without_objective` hold asserted by `task-work-ledger.fresh-activation-discriminator` and `task-work-ledger.producer-consumer-handoff` (both green in receipt 01) |
| no missing objective handoff caused by policy divergence | B, D, E (was `requested_without_objective`) |
| pending decision not lost to unrelated sessions | witness D (300 unrelated bindings) |
| concurrent sessions isolated | `model-defaults01` I |

**Necessity:** reverting ONLY the four production files (test files kept) reproduces
`5 failed | 1 passed` in the correction witness while every pre-existing TWL /
factory / coordinator / controller suite stays green (`5 failed | 503 passed`, the
five failures being exactly the divergence witnesses). Restoring the correction
returns the whole set to GREEN.

## 6. W4 — receipts and handoff

`.factory/evidence/ACT-CLINEMM-TWL-MODEL-DEFAULTS-01-CORRECTION-01/` holds the raw
command output of every gate, each bound by digest to the work item:

| Receipt | Subject |
| --- | --- |
| `01-closure-witnesses.log` | correction witnesses + affected TWL/config suites (WITH the correction) |
| `02-typecheck.log` | `tsc --noEmit` |
| `03-lint.log` | biome check on the touched files |
| `04-necessity-reverted.log` | the same suites with ONLY the correction reverted (necessity) |
| `05-bridge-with.log` / `05-bridge-without.log` | connected-lifecycle bridge domain WITH / WITHOUT the correction |
| `06-source-identity.log` | digests of the touched files |
| `07-cleanup.log` | debug-profile / temp-dir cleanup evidence |

No baseline was refreshed. No temporary credential-bearing debug profile was created
by this session (nothing was launched; `~/.cline2` carries its pre-existing mtime) and
no `twl-activation-authority-*` directory was left behind (`afterEach` cleanup
verified).

### Canonical exact-head dogfood packaging handoff

```bash
cd <repo> && git rev-parse HEAD          # commit containing this ACT
cd apps/vscode
bun install
bun run check-types                      # protos + tsc (+compat, webview)
bun run build:webview
IS_DEV=false bun esbuild.mjs             # production bundle
mkdir -p ../../dist
cd ../.. && bunx @vscode/vsce package \
  --out dist/cline-twl-activation-authority-correction01-<HEAD>.vsix
sha256sum dist/cline-twl-activation-authority-correction01-<HEAD>.vsix
```

Artifact check: `unzip -p <vsix> extension/dist/extension.js | grep -c "TWL execution policy"` ≥ 1.

### LIVE operator qualification (unchanged, short)

One fresh MiniMax M3.1 Flash task with BOTH TWL environment switches unset; verify the
durable sidecar appears with `completionPolicy === semantic_attestation_authorized`, the
TWL tool is registered, no `boundedObjectivePolicy` request appears, and the log line
`[SessionFactory] TWL execution policy … taskWorkLedger=model_configuration_default`.
No repetition of Round C.

## 7. Out of scope (untouched)

Elm, scheduling, quantum accounting, assurance relaxation, permission infrastructure,
context ceiling, per-objective reasoning effort, global default-on rollout, REC-06.

