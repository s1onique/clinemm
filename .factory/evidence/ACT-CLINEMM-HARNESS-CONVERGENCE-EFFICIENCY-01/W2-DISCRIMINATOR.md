# HCE-01 / W2 — Causal discriminator

## Witness

`apps/vscode/src/sdk/__tests__/completion-drain-discriminator01.hce01-w2.test.ts`
(real `BackgroundNotifyCoordinator` + real `formatCompletionContinuationPrompt`, zero
provider inference).

Driver:

```
cd apps/vscode
PATH="$HOME/.bun/bin:$PATH" bun node_modules/vitest/vitest.mjs run \
  --config vitest.config.ts src/sdk/__tests__/completion-drain-discriminator01.hce01-w2.test.ts
```

Result: `Tests 4 passed (4)`.

## First violated invariant (NAMED)

**IDENTITY ENUMERATION FAILURE** in the completion-continuation prompt — the SOLE
model-facing channel that enumerates the outstanding terminal-result identities.

The formatter `formatCompletionContinuationPrompt`
(`apps/vscode/src/sdk/background-notify-coordinator.ts:565-694`) writes each identity as a
`  - <jobId>` line into a list budget derived from
`COMPLETION_CONTINUATION_PROMPT_MAX_BYTES = 2048` (`:475`). When the held set exceeds the
budget it emits `[+K more held jobIds — call command_status with each held jobId observed
via this prompt's prefix]` (`:674-679`). That suffix names NO jobIds and there is **no
prefix→jobId mapping**, so the truncated tail is unactionable.

Because `command_status` is a SINGLE-JOB tool (`command-status-tool.ts inputSchema.required
= ["jobId"]`) and **no batch/enumeration tool exists** (only `command_status` and
`cancel_command` are registered), the model cannot learn the tail identities from any other
surface. Confirmed empirically: for N=256 the prompt names only ~51 identities and the
un-named tail strings appear NOWHERE in the prompt.

Consequence (measured): an N-identity held set drains in `ceil(N/~51)` autonomous
continuation rounds (continuation amplification), each a provider invocation, and the tail
is not enumerable in one prompt — inviting prefix probing (matches the MC-02 incident shape
"truncated job identities and attempted prefix probing").

## Competing mechanisms — discriminated

| Mechanism | Verdict | Evidence |
|---|---|---|
| M1 Missing canonical settlement | **REFUTED** | `consumeNonNotifyTerminalObservation` / `resolveObligation` / `consumeTerminalReceipt` fully settle an N=256 set → count 0, ids `[]` (test M1). |
| M2 Unnecessary semantic acknowledgment | **REFUTED** | Non-notify fire-and-forget terminal facts are recorded at LAUNCH handoff (`vscode-run-commands-tool.ts:2188`) BEFORE the model observes them → observation is genuinely required per BCB01 §0.1, not redundant. notify=true facts are delivered via the wake prompt and settled by `runAcknowledgedSettlement` on delivery ack — no redundant class. |
| M3 Identity enumeration failure | **CONFIRMED (first invariant)** | test M3: truncation suffix present, named < held, tail strings absent from prompt. |
| M4 Receipt retention / reclamation failure | **REFUTED** | `settleObligationCredit` releases every representation of the obligation together (test M4: nonNotify→0, held→0, reserved→0). |
| M5 Continuation amplification | **CONSEQUENCE of M3** | test M5: drain of 256 requires >1 round (ceil(N/≈51)); strictly monotone contraction. |
| M6 New obligations during finalization | **REFUTED** | drain only contracts the held set (test M5 monotonicity); no new markers/observations created. |

## Incidental observation (recorded, not the discriminator)

The whole prompt can exceed `COMPLETION_CONTINUATION_PROMPT_MAX_BYTES` by a small bounded
margin (~150 bytes at N=256 → 2197 measured) because the `[+K more …]` suffix and the
`[runtime-control: …]` provenance tag are appended AFTER the list budget is computed and
are not subtracted from it. This does not change the causal conclusion (the named list is
byte-bounded) but is noted for the repair.

## Why not "unnecessary semantic acknowledgment"

The ACT forbids equating result availability / delivery / transport success with canonical
observation. In the witness the host terminal listener recorded the facts
(`recordNonNotifyTerminalObservation`) — that is host availability, NOT model observation.
The model still has not seen the terminal facts, so a `command_status` observation is
legitimately required. The defect is therefore NOT that observation happens, but that the
observation cannot be COMPLETELY and BOUNDEDLY directed at the outstanding identity set in
one shot.

## Repair direction (carried to W3)

Smallest change to the existing authoritative receipt / completion seams: a **bounded batch
observation** in `command_status` (observe every genuinely-outstanding owned terminal
identity for the active owner in ONE call, returning per-result identity + disposition,
settling each through the existing Path B/C settlement with the existing owner guard). This
preserves semantic observation (the model still sees each result), removes the inaccessible
tail (no numbering/truncation dependence), and removes the `ceil(N/~51)` amplification.
