# ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01 — W0 Preflight

Evidence class: STRUCTURAL (source + command output). No model-backed execution in W0.

## W0.1 Repository identity

| Field | Value |
| --- | --- |
| Canonical repository root | `/Volumes/UserData/Users/chistyakov/Projects/SPbNIX/clinemm-third` (`git rev-parse --show-toplevel`) |
| Current branch | `main` |
| ENTRY_HEAD | `b78e27cc57d2dec655f4ed285b36f84a54be3691` |
| ENTRY_TREE | `58c6353d43217ad91880383a296596ff06e4719f` |
| ENTRY_COMMIT_DATE | `2026-12-05 10:58:06 +0300` |
| Remote identity | `origin git@github.com:s1onique/clinemm.git` (fetch and push) |
| Worktree state | clean (`git status --porcelain` empty at preflight) |
| Worktrees | single worktree (`git worktree list` → one entry, `main`) |
| Protected stashes | none (`git stash list` empty) |
| Exempt files | none declared for this ACT |
| Canonical ACT dir | `.factory/acts/` (326 files) |
| Canonical evidence dir | `.factory/evidence/` (445 entries) |
| Canonical ledger | `.leamas/ledger/` (authority mode `LEDGER_AUTHORITATIVE`) |
| Generated board | `.factory/generated/ledger-board.md` (read-only projection) |

Unexpected tracked dirt: **NONE** → `HALT_UNEXPECTED_TRACKED_DIRT` not triggered.

Applicable project instructions: root `AGENTS.md` (Bun toolchain, Node runtime), `.clinerules/*`
(bun-and-node, network, protobuf-development, sdk-migration, storage, general), `sdk/AGENTS.md`.

Epic board state for `EPIC-CLINEMM-POST-AGI-ARCHITECTURE`: `leamas ledger list --epic
EPIC-CLINEMM-POST-AGI-ARCHITECTURE` returns **no records**. This ACT is the first
registered item of that epic; the canonical work ledger for this ACT is the session-owned
task-work ledger (see W0.4). No parallel ledger was introduced.

## W0.2 Continuity — located prior evidence (locators only, not re-litigated)

| Topic | Canonical locator |
| --- | --- |
| TWL execution continuity | `.factory/acts/ACT-CLINEMM-BACKGROUND-*.md`, `apps/vscode/src/sdk/task-work-ledger/` (`session-binding.ts`, `before-model-composition.ts`, `request-instruction.ts`) |
| TWL knowledge reuse / affordance | `apps/vscode/src/dev/knowledge-affordance/ka01-dogfood.ts`, `docs/acts/ACT-CLINEMM-R2-TASK-WORK-LEDGER-RECON-01/REPORT.md` |
| Quantum allocation telemetry | `apps/vscode/src/sdk/task-work-ledger/allocation-evidence.ts`, `terminal-telemetry-projection.ts` |
| Flight Recorder consolidation | `apps/vscode/src/sdk/__tests__/flight-recorder-consolidation01.*.test.ts` |
| PCK evidence authority | `sdk/packages/core/src/extensions/context/precompaction-knowledge-checkpoint/` |
| FWL durable knowledge | `.leamas/ledger/knowledge/`, `factory/scripts/fwl/` |
| HEP foundation / execution boundary | `tools/hep-qualification/`, `.factory/acts/ACT-CLINEMM-ELM-SEAM0*.md` |
| Output-limit recovery | `sdk/packages/agents/src/agent-runtime.output-limit-recovery-*.test.ts` |
| Background-job continuation / terminal settlement | `sdk/packages/core/src/extensions/tools/null-runcommands-abort-recon01.test.ts`, `apps/vscode/src/sdk/command-job-manager.ts` |

No closed investigation was reopened. The only prior report consulted for orientation is
`docs/acts/ACT-CLINEMM-R2-TASK-WORK-LEDGER-RECON-01/REPORT.md`; its claims were not
accepted without source inspection (W1 inspects the source directly).

## W0.3 Existing experiment capability (explicit availability classification)

| Capability | Location | Availability |
| --- | --- | --- |
| Headless/SDK execution entry point | `sdk/packages/core/src/runtime/host/local-runtime-host.ts` (`LocalRuntimeHost`), `apps/cli/src/runtime/run-agent.ts` | **AVAILABLE** (no GUI) |
| CLI one-shot agent | `apps/cli` (`bun run cli -p ...`); `apps/cli/src/main.ts` supports an explicit `--system-prompt` override | **AVAILABLE** |
| Mock model fixtures | `ScriptedModel` classes across `sdk/packages/agents/src/*.test.ts` (~40 files) | **AVAILABLE** (deterministic, non-model) |
| Provider test clients / live provider runner | `sdk/packages/llms/src/tests/provider-live.test.ts`, `provider-live-runner.ts`, `provider-live-config.ts`, `live-providers.example.json` | **AVAILABLE** — gated by `LLMS_LIVE_TESTS=1` + `LLMS_LIVE_PROVIDERS_PATH`; supports `apiKeyEnv` indirection |
| Provider VCR | `sdk/packages/llms/src/tests/provider-vcr/` | **AVAILABLE** (replay only; NOT model-backed) |
| Integration harness | `sdk/packages/core/src/runtime/orchestration/*.test.ts`, `apps/vscode/src/sdk/__tests__/*.c24-c-bridge.test.ts` | **AVAILABLE** |
| Prompt assembly tests | `sdk/packages/shared/src/prompt/cline.test.ts`, `prompt/system/act-mode-execution-transition01.test.ts` | **AVAILABLE** — authoritative request-boundary seam for W1/W3 |
| Request capture surfaces | `AgentModelRequest.requests` capture in scripted models; `sdk/packages/llms/src/providers/prefix-forensics-capture.ts` | **AVAILABLE** (in-process) |
| Runtime telemetry exporters | `sdk/packages/shared/src/runtime/model-behavior-trace.ts`, `agent-runtime.token-evidence-capture01.test.ts`, `apps/vscode/src/sdk/task-work-ledger/terminal-telemetry-projection.ts` | **AVAILABLE** |
| Evaluation / benchmark tooling | `evals/` (`cline-bench`, `smoke-tests`, `tool-precision`), `benchmarks/causal-ledger/` | **PARTIAL** — `evals/e2e` needs Docker + Harbor + Anthropic key; `benchmarks/causal-ledger` is fixture-based |
| Isolated repository/worktree support | `git worktree` available; `~/.cline2` isolated data dir already used by the debug harness | **AVAILABLE** |

### Model route availability (W4 prerequisite discovery)

| Route | Credential state | Note |
| --- | --- | --- |
| OpenRouter | `~/.cline/data/secrets.json` has `openRouterApiKey`; `~/.cline2/data/secrets.json` has `openRouterApiKey` | **PRESENT** (already-authorized local secret) |
| OpenAI native | `~/.cline/data/secrets.json` has `openAiApiKey` | **PRESENT** |
| MiniMax | `~/.cline/data/secrets.json` and `~/.vscodium-clinemm3/cline-data/secrets.json` have `minimaxApiKey` | **PRESENT** |
| Anthropic direct | no `ANTHROPIC_API_KEY` in env; absent from the inspected secrets files | **ABSENT** |
| Environment variables | no `ANTHROPIC/OPENAI/CLINE_/OPENROUTER/MINIMAX` env vars set in this shell | **ABSENT** |

Network egress probe: `https://openrouter.ai/api/v1/models` → HTTP 200.

Conclusion: a **model-backed experiment is executable without GUI interaction and without
new infrastructure**, using the already-authorized OpenRouter/OpenAI/MiniMax secrets via
the existing `LLMS_LIVE_TESTS` provider route or the CLI. This answers W0.3's question in
the affirmative. No new subscription, network route, or provider default change is needed.

## W0.4 Safe execution boundary

- Experiment harness lives at the production prompt-assembly seam
  (`sdk/packages/shared/src/prompt/`), plus test-scoped fixtures; evidence lives under
  `.factory/evidence/ACT-CLINEMM-SCAFFOLD-ABLATION-RECON-01/`.
- No production default changes. Any experimental override must be default-off, explicitly
  selected, removable, and free of state-semantic effects when disabled.
- Production ClineMM behavior is preserved byte-for-byte when the override is disabled.

## W0.5 Commands executed (preflight)

```
git rev-parse --show-toplevel / --show-current / HEAD / HEAD^{tree}
git status --porcelain=v1        # empty
git stash list                    # empty
git worktree list
git remote -v
leamas ledger list --epic EPIC-CLINEMM-POST-AGI-ARCHITECTURE   # no records
curl -s -o /dev/null -w '%{http_code}' https://openrouter.ai/api/v1/models   # 200
```

W0 completion: repository identity established, existing relevant evidence located, safe
execution boundary identified, and model-backed experiment capability confirmed available.
