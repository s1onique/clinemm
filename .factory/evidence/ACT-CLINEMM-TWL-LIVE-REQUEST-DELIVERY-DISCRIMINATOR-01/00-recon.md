# ACT-CLINEMM-TWL-LIVE-REQUEST-DELIVERY-DISCRIMINATOR-01 — 00 recon

Causal discrimination of the first production boundary at which the TWL
active-objective instruction becomes absent, and the bounded integration repair.

## W0 — frozen live evidence (as supplied; not re-observed here)

| Fact | Value |
| --- | --- |
| DOGFOOD_SOURCE_HEAD | `550fb7d60587c5d414108b71f093846c5659c268` |
| ENTRY_HEAD (discovered) | `550fb7d60` (`git rev-parse HEAD` at task start) |
| LIVE_SESSION | `1796080848682_2jbcm` |
| RUN_ID | `run_GHyaweae` |
| MODEL | `qwen3.8-flash-next-q2_0` |
| request summaries | 74 |
| final tool messages | 54 |
| final user messages | 20 |
| recurring identical user messages | 18 × 355 bytes, every four iterations |
| max final user message | 363 bytes |

Tracked-tree state at start: clean except `factory/scripts/fwl/leamas-provision.lock`
(pre-existing, unrelated to this ACT).

The live session and its AI SDK prompt summaries are NOT present in the local
`~/.cline` / `~/.cline2` data directories and are NOT added to the repository:
the population above is treated as frozen operator evidence and preserved
read-only. No credential-bearing artifact is committed.

## W1 — effective production hook ownership

The ordinary fresh-task path is:

```
SdkTaskStartCoordinator.initTask                  sdk-task-start-coordinator.ts:253
  -> SdkSessionConfigBuilder.build                sdk-session-config-builder.ts:37
    -> buildSessionConfig(config)                 cline-session-factory.ts:1303
      -> buildAgentHooks(StateManager.get())      cline-session-factory.ts:1696
      -> hooks: agentHooks  (TWL composition)     cline-session-factory.ts:1968
    -> config.hooks = buildAgentHooks(..., cwd, config.sessionId)   <-- :48  REPLACEMENT
  -> VscodeSessionHost.prepareStartSessionInput
    -> localRuntime: { ...input.localRuntime, hooks: config.hooks } vscode-session-host.ts:552-554
      -> ordinary model request -> hooks.beforeModel
```

FINDING (the first failing boundary): **`SdkSessionConfigBuilder.build` line 48
replaced `config.hooks` with a freshly constructed incumbent bag.** The bag that
`buildSessionConfig` had composed (the one carrying
`consumeTaskWorkLedgerSchedulingNotice` + `taskWorkLedgerActiveObjectiveInstruction`)
was discarded before the runtime ever saw it.

Consequences:

- The hook the runtime actually invoked was the incumbent bag: the file hooks
  adapter (prime + operator checkpoint). That is why the live session shows the
  incumbent 355-byte checkpoint recurring every four iterations.
- `taskWorkLedgerActiveObjectiveInstruction` had ZERO production consumers.
  `consumeTaskWorkLedgerSchedulingNotice` had zero production consumers in the
  fresh-task path as well.
- The previously qualified connected witness
  (`twl-production-lifecycle.final-closure01.c24-c-bridge.test.ts`) drives
  `buildSessionConfig` DIRECTLY and hands `config.hooks` to a `LocalRuntimeHost`
  it constructs itself (lines 327, 341-355, 385). It therefore never exercises
  the replacement, which is exactly why the defect was invisible to it. The
  builder's own unit test (`sdk-session-config-builder.test.ts`) MOCKED
  `./cline-session-factory` and asserted `expect(config.hooks).toBe(hooks)` —
  the replacement was encoded as the expected behaviour.

## W2 — binding identity and renderer disposition

At the request boundary the discriminations resolve as:

| Candidate | Verdict |
| --- | --- |
| Hook not invoked | **NO** — the incumbent `beforeModel` is invoked; the checkpoint is delivered |
| Session identity absent | **NO** — `snapshot.sessionId` is populated (`AgentRuntimeConfig.sessionId`) |
| Registry binding absent | **NO** — the host attaches at the authoritative identity boundary; the corrected effective bag resolves it |
| Active item absent | **NO** — a selected child owns the quantum |
| Suspended / terminal ledger | **NO** |
| Dispositioned active item | **NO** |
| Renderer failure | **NO** — the same renderer produces the instruction when invoked through the factory seam |
| Nonempty rendered instruction reaching the effective bag | **NO — ABSENT. This is the failing boundary.** |

The composer (not the renderer, not the ledger, not the identity join) was the
only thing missing from the effective bag. Live-RD-01/02 in
`01-red-witness.txt` show the factory path delivering and the effective bag
producing nothing at all (`beforeModel` returned `undefined`).

## W3 — message conservation

The instruction is an APPEND: `[...baseMessages, ...injected]`, one `user`-role
message with `metadata.taskWorkLedgerActiveObjective: true`. Nothing merges,
relocates or rewrites it, and no `requestConfig` surface overrides the message
collection between `beforeModel` and the provider-bound request in this path.

Absence of the marker in the effective bag is therefore absence of the bytes,
not a summary-capture artifact: at the effective seam `beforeModel` returned
`undefined` — the request was not modified at all.

Identity of the recurring 355-byte final user message: the only mechanism in the
effective bag that appends an IDENTICAL user-role message on a fixed cadence is
the operator checkpoint (`buildCheckpointMessage`; deterministic id
`before-model-checkpoint-<session>-<milestone>`; milestone = completed
tool-using turns / interval). `LIVE-RD-08` holds that signature: exactly ONE
copy per milestone, byte-identical across deliveries, period = interval.
EVIDENCE LIMIT: the live `beforeModelCheckpointText` is not present in any local
CLINE data directory, so the 355-byte body could not be byte-compared against
the live configuration and the published fingerprint
`81a432d9…9705d2` is recorded, not recomputed. The cadence/role/uniqueness
signature is established executably; the exact live bytes are not.

No new capture framework was added and no structural probe was required.
