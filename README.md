# Cline--

**Probabilistic intelligence. Deterministic authority.**

Cline-- (ClineMM) is an independent fork of [Cline](https://github.com/cline/cline) building a more predictable, observable and verifiable coding-agent harness for VS Code / VSCodium.

Use a capable model to investigate a codebase, edit files, run commands and verify changes. Let the harness own the boundaries that should not depend on a model's confidence: permission to act, execution lifecycle, recorded evidence, and whether a task is actually ready to complete.

We develop and dogfood Cline-- on real software and infrastructure projects, with an emphasis on self-hosted and open-weight models. Cloud providers and OpenAI-compatible endpoints are supported through the inherited SDK. The architecture is model-independent at selected authority boundaries; model quality, latency, tool calling and provider behavior still matter.

## Why Cline--?

Most coding agents offer file editing, search, terminal access, model selection, skills and MCP. We retain that foundation rather than treating those features as novel. Our focus is what happens when an agent works for a long time, encounters failures, has outstanding obligations, or operates near a permission boundary.

- **Models propose; the harness decides.** Selected authorization, allocation, execution and completion decisions are made by explicit host and policy-kernel rules.
- **Completion is a state transition, not a sentence.** A completion proposal can be held while an owned command or a required verification obligation remains outstanding.
- **Evidence beats confidence.** Executable checks, subject-bound receipts and observed tool outcomes are distinct from a model's semantic judgment.
- **Progress is not activity.** Repeated polling, retries and tool calls are not automatically evidence of useful progress. Recovery has bounded allowances rather than an unlimited retry loop.
- **Speed and correctness belong together.** Reliability mechanisms should reduce rework and operator intervention; we do not claim a speed or cost advantage without comparative measurements.

## What's new

Recent work extends the core harness beyond completion and approval logic into code discovery, source integrity, context economics and recovery. The following describes the repository's current implementation and recorded qualification, **not a release announcement**.

| Capability | What it provides | Current scope |
| --- | --- | --- |
| **Named model profiles** | Save a model together with a provider-configuration instance and switch between profiles in the chat composer; the profile references the credential-owning instance rather than duplicating secrets. | Implemented VS Code profile store and quick-switch UI. Provider/model compatibility and credential configuration still apply. [Profile contract](apps/vscode/src/sdk/profile-store/contracts.ts) · [Quick switch](apps/vscode/webview-ui/src/components/chat/ModelProfileQuickSwitch.tsx) |
| **Verified Execution and task work ledger** | Host-owned obligations, executable verification receipts, work allocation and explicit settlement; baseline-relative checks can compare paired observations rather than require an unrelated pre-existing failure to disappear. | Scoped dogfood routes, including eligible ClineMM engineering tasks. The bundled pack contains `repository-hygiene` and `extension-typecheck`; baseline-relative admission/settlement is separately gated. Semantic attestation requires independent authorization. [Verification pack](apps/vscode/src/sdk/task-work-ledger/verification-packs/clinemm.verification-pack.json) · [Relative settlement](apps/vscode/src/sdk/task-work-ledger/baseline-relative-settlement.ts) |
| **Managed background work and bounded recovery** | Managed commands have explicit status, cancellation, structured joining, terminal observation and settlement. Recovery distinguishes new evidence from repeated observations and limits autonomous continuation after exhaustion. | Integrated selected SDK paths; structured command joining is dogfood-enabled. Late settlement and restart boundaries have scoped source witnesses, not universal crash recovery or exactly-once execution. [Job manager](apps/vscode/src/sdk/command-job-manager.ts) · [Recovery policy](sdk/packages/shared/src/agents/execution-stagnation.ts) |
| **Repository-aware tools** | `list_repository_files`, `inspect_git`, `glob_workspace_files` and `inspect_json` offer bounded typed discovery and data inspection without requiring an arbitrary shell command for those operations. | Dogfood defaults on; repository tools also require a complete host read-authority binding, current task identity, trust and disclosure checks. `inspect_json` only interprets supplied JSON. [Tool registration](apps/vscode/src/sdk/vscode-runtime-builder.ts) · [Glob qualification](.factory/evidence/ACT-CLINEMM-SDT-01-C2-FINAL-ENVELOPE-AND-TERMINAL-CORRESPONDENCE-CLOSURE-01/REPORT.md) |
| **Revision-aware and repository-scoped editing** | A supported complete file read can carry a source-revision assertion, and a subsequent edit can require that revision. Editor mutation scope is independent of auto-approval: Allow all cannot grant authority outside the task repository. | Source-qualified bounded routes. Revision preconditions are optional on the legacy editor route; not all edits are revision-bound. Canonical-path scope is not descriptor-level race protection or an OS sandbox. [Revision evidence](.factory/evidence/ACT-CLINEMM-HAA-03-04-COMPOSED-REVISION-AUTHORITY-CORRESPONDENCE/README.md) · [Scope authority](apps/vscode/src/sdk/editor-mutation-scope.ts) |
| **Semantic navigation** | `code_intelligence` uses editor language providers to find definitions and references, with bounded output and source/target read-authority checks. | Dogfood default on, public/stable off; hover is refused. The built-in TS/JS provider's live witness remains outstanding. This is not a full language-server or semantic refactoring suite. [Tool](apps/vscode/src/sdk/code-intelligence-tool.ts) · [Host](apps/vscode/src/sdk/code-intelligence-vscode-host.ts) |
| **Native document formatting** | An explicit `format_document` route requests the editor's formatting provider for one open document and is designed to apply the proposal against its original revision under host authorization. | **Qualification hold.** The registry enables reachability in dogfood, but the latest formatter lifecycle and registered-authority correction is partial: mandatory successor formal qualification is open, and native/live execution is not established. Do not treat it as available, qualified formatter parity. [Current report](.factory/evidence/ACT-CLINEMM-SDT-02-C2-C1-REGISTERED-AUTHORITY-AND-FORMATTER-LIFECYCLE-CLOSURE-01/REPORT.md) |
| **Context economics and result integrity** | Bounded text and structured tool-result projection, explicit omission accounting, compaction observations, and attribution of preparation, attempted requests and provider-reported usage. | Source-qualified for defined input/result domains; preparation attribution is dogfood-enabled. Predictive context pressure is shadow-only. A projection cap is not a whole-request token cap, and estimates are not observed usage or causal savings. [Context economics evidence](.factory/acts/ACT-CLINEMM-HAA-04-05/EPIC_CLOSURE.md) |
| **Recoverable results and session history** | Occurrence-bound tool-result references can resolve against retained canonical content after service reconstruction; scoped job admission/acknowledgement records and versioned session-artifact decoding improve recovery boundaries. | Bounded source qualification. No guarantee of arbitrary OS-crash recovery, automatic effect replay, unlimited retention or cross-session entitlement. [Recovery evidence](.factory/evidence/ACT-CLINEMM-DHP-04-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01/guarantee-ledger.md) |
| **Memory provenance and extension boundaries** | MYC recall provenance identifies request-local recall contributions, records their presence or uncertainty at a supported final-request capture boundary, and classifies recalled content as data rather than authority. An explicit host-mediated extension admission route covers selected result-transform contributions. | Recall provenance is dogfood-enabled; the extension admission route requires a separate grant. No demonstrated backend project isolation, durable recall lineage across compaction/fork/resume, universal plugin confinement or live serializer equivalence. [Memory and hooks evidence](.factory/evidence/ACT-CLINEMM-HAA-05-05-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01/EPIC_CLOSURE.md) |
| **Operator-controlled worker interface** | A local MCP control seam exposes run-state inspection and separately authorized execution control of a ClineMM worker, reusing the production controller. | Explicit operator opt-in, default off for both read and mutation grants; optional content disclosure is separate. Local AF_UNIX transport, not a general remote orchestration service or unrestricted autonomous delegation. [Operator launch](apps/vscode/src/sdk/control-seam/OPERATOR-LAUNCH.md) |
| **Observability and incident analysis** | Provider-request summaries, execution/lifecycle traces, automatic incident export, and an operator-facing **Analyze Incident…** action for profiling an existing local capture. | Selected local telemetry and dogfood defaults; full provider capture is opt-in and may retain sensitive contents. Profiler source and adapter witnesses are qualified; desktop smoke is operator-pending. [Incident export](apps/vscode/src/sdk/automatic-incident-export.ts) · [Profiler evidence](.factory/evidence/ACT-CLINEMM-TDP-04-UI-INCIDENT-PROFILER-OPERATOR-BUTTON-01/REPORT.md) |

## How does Cline-- compare with other harnesses?

Feature names alone do not establish parity. A tool called `edit`, a permission prompt, and a completion hook may have very different authority, failure and recovery semantics. Our aim is useful overlap with the mainstream coding-agent workflow, plus rigorous execution contracts where they matter to our workloads.

| Area | Cline-- | Other harnesses / remaining differences |
| --- | --- | --- |
| Everyday coding | Inherited Cline SDK and IDE workflows: model/provider configuration, file reads and edits, search, commands, skills, MCP and planning. ClineMM adds a VS Code model-profile store and scoped typed tools. | [Cline](https://docs.cline.bot/core-workflows/plan-and-act), [OpenCode](https://opencode.ai/docs/agents/) and [Claude Code](https://code.claude.com/docs/en/how-claude-code-works) offer overlapping workflows. Surface, defaults and tool contracts are not identical; current upstream releases are not automatically equivalent to the fork. |
| Code intelligence and discovery | Bounded workspace glob, repository/Git inspection and reduced-scope editor-backed semantic navigation. | OpenCode and [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/DeepSeek-Harness) were compared against pinned source. Our recent discovery work addresses specific gaps. OpenCode also documents [glob discovery](https://opencode.ai/docs/tools/) and [post-edit formatters](https://opencode.ai/docs/formatters/), which are not the same contract as our explicit revision-conditional formatter. Full LSP, formatting, browser and programmable tool-surface parity is not established. |
| Delegation and orchestration | Inherited team/child-session mechanisms and managed command lifecycle; the recent reliability work focuses on scoped completion, recovery and settlement. | OpenCode has documented child agents and their own permission controls; DSH's pinned design has an explicit delegation-depth limit. Structured concurrent delegation and comparable delegation-depth guarantees are not established for our dogfood path. [OpenCode agents](https://opencode.ai/docs/agents/) · [DSH comparison](docs/upstream-parity/dhp-dsh-semantic-c6.md) |
| Context and tool results | Compaction, bounded projections, recoverable occurrence-bound result references, context-pressure observation and provenance. | Other harnesses also compact context, manage tool-output limits and expose context/usage information; DSH has distinct spill and session-transaction mechanisms. No claim that our implementation is equivalent, more token-efficient or faster. |
| Permissions and execution | Host approval, repository-scoped editor mutation, selected Elm authority decisions, and Seatbelt command sandbox selection on macOS. | OpenCode has agent-level permission rules; Claude Code documents permissions, checkpoints and hooks. Their contracts differ. ClineMM does not establish equivalent Linux/Windows isolation or confinement of every tool. [Claude Code hooks](https://code.claude.com/docs/en/hooks) |
| Completion and verification | Explicit completion authorization, host-owned task obligations and executable verification receipts, with selected formal models and production-seam correspondence. | Other harnesses support testing, task tracking and completion hooks. Our distinguishing design is the composition of these particular authority and evidence boundaries; we do not claim other agents lack verification or that ours proves arbitrary tasks correct. |

### Evidence behind the comparisons

- **OpenCode:** [capability matrix](docs/upstream-parity/chp-capability-matrix.md) and [decision summary](docs/upstream-parity/chp-decision-summary.md) — 97 tracked candidate records against pinned OpenCode v2.6.6 and a historical ClineMM source pin; semantic qualification is partial.
- **DeepSeek Harness (DSH):** [semantic matrix](docs/upstream-parity/dhp-dsh-semantic-c6.md) — 109 statically reviewed rows on pinned DSH preview (0.3.0-rc.4) and ClineMM sources, including unresolved semantic claims. [Bounded adoption closure](.factory/evidence/ACT-CLINEMM-DHP-04-BOUNDED-EPIC-CLOSURE-AND-DOGFOOD-HANDOFF-01/README.md) distinguishes delivered repairs, shadow-only observations and deferred work.
- [Harness reconnaissance](.factory/evidence/ACT-CLINEMM-HAR-03-OPENCODE-STATIC-ARCHITECTURAL-RECON-01/README.md) and research into [Pi / Oh My Pi](.factory/evidence/ACT-CLINEMM-HAR-04-PI-OHMYPI-STATIC-ARCHITECTURAL-RECON-01/README.md), [Sakana](.factory/evidence/ACT-CLINEMM-HAR-02-SAKANA-STATIC-ARCHITECTURAL-RECON-01/README.md), [Swamp](.factory/evidence/ACT-CLINEMM-HAR-05-SWAMP-STATIC-ARCHITECTURAL-RECON-01/README.md) and [Dirac](.factory/evidence/ACT-CLINEMM-HAR-06-DIRAC-STATIC-ARCHITECTURAL-RECON-01/README.md) inform selected architectural decisions; reconnaissance alone is not feature adoption.

These are bounded source comparisons, not a live benchmark, a percentage of complete parity, or a ranking of coding ability. The frozen matrices describe their original pins; subsequent ClineMM work does not retroactively change their findings. Upstream Cline and Claude Code references above provide public workflow context, not a source-audited parity matrix.

## Architecture in brief

```mermaid
flowchart TD
    M[LLM / provider] -->|Proposals| R[Agent runtime]
    R --> P[Policy and state authority]
    P -->|Authorized operations| H[Host / tools / MCP]
    H -->|Results and observations| R
    R --> E[Evidence and task state]
    E --> P
    P -->|Admitted completion| U[User interface]
    V[Formal models and qualification tests] -. Validate selected contracts .-> P
```

This is a conceptual view, not a complete runtime call graph. Cline-- retains Cline's TypeScript SDK and IDE foundation; TypeScript still orchestrates effects. Six [Elm kernel projects](apps/vscode/elm/) cover selected task state and policy decisions. For example, the VS Code SDK session-event coordinator requires the [Elm completion decision](apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts) on its selected production boundary; a refusal or failure does not authorize completion there. Background notification consumption also has an [Elm-backed decision boundary](apps/vscode/src/sdk/background-notify-coordinator.ts).

**Formal verification is a development discipline, not a description of the entire runtime.** The repository contains [Dafny models, correspondence drivers and mutants](tools/formal-verification/verification/) for specific contracts, with an executable [qualification entrypoint](tools/formal-verification/qualify.sh). The canonical dogfood builder requires the configured adversarial VTK qualification gate. Dafny and its toolchain are build/development-time tools, not runtime dependencies. The repository's entire proof inventory is not necessarily enrolled in the mandatory gate; coverage and freshness qualification continue.

## Profiles, security and qualification

- **Integrated** means the relevant production path calls the mechanism; it is not universal correctness or a live qualification claim.
- **Dogfood** means a capability is reachable in the isolated development profile under its own eligibility and authorization checks. It is not necessarily a public/stable default, successful runtime admission or an installed-extension witness.
- **Source-qualified** means the recorded bounded claim has appropriate executable evidence on a specific source subject. Tests, formal models, correspondence, synthetic real-seam fixtures and live observations have different meanings.
- **Shadow / experimental / hold** means observational, explicitly gated or incomplete work. It must not be interpreted as a generally available authority.

The [typed feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts) and [activation resolver](apps/vscode/src/sdk/dogfood-feature-activation.ts) describe the configured defaults and explicit overrides. They do not bypass approvals, repository authority, applicability, or independent consent. Task-ledger activation, executable qualification, check selection and model semantic attestation are separate decisions. Effective HEP policy and agent-authored policy admission are not profile defaults.

The VS Code [sandbox selector](apps/vscode/src/sdk/sandbox-policy.ts) defaults to Seatbelt on supported macOS hosts, with an explicit opt-out; non-macOS hosts default to classic execution through this selector. Approval checks and path classification are not substitutes for OS isolation, nor do they establish confinement of MCP servers or every host effect. See our [security policy](SECURITY.md).

VS Code / VSCodium is our canonical engineering and dogfood surface. The inherited CLI, desktop and SDK surfaces exist but should not be assumed to provide identical ClineMM functionality, support or qualification. We do not claim general production readiness, universal duplicate-completion prevention, guaranteed task completion, or qualification across all providers, operating systems and models.

## Engineering discipline: Factory

We call our evidence-driven engineering workflow the **Factory**. For repairs, we aim to reproduce the actual failure, identify its production boundary and cause, demonstrate a bounded correction, and test that unrelated behavior is preserved. For selected contracts we add formal verification, executable correspondence and isolating negative controls.

We bind qualification to source and artifact identity, distinguish host verification from model attestation, and retain partial or blocked outcomes instead of promoting them to completion. The goal is faster learning and fewer unsupported claims, not process for its own sake.

## Build a local dogfood extension

Use the repository's pinned development toolchain and build prerequisites. From a clean checkout, the canonical dogfood builder is:

```bash
python3 scripts/build-dogfood-vsix.py
```

The [builder](scripts/build_dogfood_vsix_lib.py) runs source-delivery checks and mandatory configured VTK qualification in the packaging worktree, using its pinned Nix environment and validating the gate receipt. A failed gate does not publish a VSIX. The builder reports the source commit, version, artifact path, byte size and SHA-256. Install the resulting VSIX into a dedicated test profile for evaluation without replacing your daily editor configuration.

A successful build establishes its configured gates on that source subject, not a passing live dogfood campaign. This is a local development workflow, not an instruction to install upstream Cline from its marketplace listing.

## Explore the repository

- [SDK architecture](sdk/ARCHITECTURE.md) — inherited runtime foundation.
- [Task lifecycle and completion authority](docs/architecture/task-lifecycle/README.md) — source-bound audit charts and transition ownership.
- [Elm architecture and evidence](docs/architecture/elm/) — policy migration and qualification work.
- [Formal verification](tools/formal-verification/README.md) — development-time tooling, scope and qualification.
- [Factory tooling](factory/README.md) — reproducible baseline and evidence tooling.
- [Provider configuration](docs/provider-config/) and [model-profile implementation](apps/vscode/src/sdk/profile-store/) — provider and model selection.
- [Feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts) — actual activation settings and exclusions.

Inherited documentation may describe upstream behavior. Check the fork's current source and qualification evidence when exact behavior matters.

## Upstream and license

Cline-- is an independent fork of [Cline](https://github.com/cline/cline), and we are grateful to the original project and its contributors. It is not an official release of upstream Cline.

This repository is licensed under the [Apache License 2.0](LICENSE).
