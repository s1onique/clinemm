# Cline--

**Probabilistic intelligence. Deterministic authority.**

Cline-- (ClineMM) is an independent fork of [Cline](https://github.com/cline/cline) developing a more predictable, observable and verifiable coding-agent harness.

The goal is not to build another chatbot or to make a model sound more intelligent. It is to let capable models do real engineering work while a reliable, model-independent execution layer controls what they are allowed to do, what actually happens, and when the work can honestly be called complete.

We develop and dogfood Cline-- on real software and infrastructure projects, with an emphasis on self-hosted and open-weight models.

## Why Cline--?

A powerful model is only one part of a coding agent.

An agent also needs to manage permissions, long-running commands, interruptions, retries, tool results, context limits, state transitions and recovery. Each of these is a potential source of incorrect behavior that a better prompt or a larger model cannot reliably eliminate.

We believe that:

- **Models propose; the harness decides.** Authorization, execution and completion should follow explicit rules rather than depend on the wording of a model response.
- **Completion is a state transition, not a sentence.** A task should only be reported complete when its relevant obligations and execution state permit it.
- **Evidence beats confidence.** Tests, tool results and captured execution traces are more valuable than an agent claiming that something worked.
- **Model choice should be operational, not architectural.** The harness should remain useful across providers and deployments.
- **Speed and correctness belong together.** Reliability mechanisms should reduce rework and operator intervention, not introduce unnecessary ceremony.

## What is implemented, and what is not

The following describes the current code, not a feature-completeness promise. **Integrated** means the mechanism is called by the relevant production path. **Dogfood** means the capability is reachable under the dogfood profile and its own eligibility/authorization checks; it does not mean every live witness has passed. **Experimental** means an implementation or observation path exists, but is not a generally enabled production authority.

| Area | Implemented today | Scope and remaining work |
| --- | --- | --- |
| Execution and completion authority | **Integrated.** The VS Code SDK controller wires host command approval and a mandatory Elm completion decision into the session-event coordinator; the coordinator does not commit through this decision boundary if Elm refuses or fails. [Controller](apps/vscode/src/sdk/SdkController.ts), [completion coordinator](apps/vscode/src/sdk/sdk-session-event-coordinator.ts), [Elm runtime](apps/vscode/src/sdk/completion-authority-elm-authority-runtime.ts). | Applies to the selected VS Code SDK paths. This is not a proof of universal authorization, absence of duplicate completion, or eventual completion. Cross-authority and live lifecycle qualification continue. |
| Background jobs and task lifecycle | **Integrated, with additional dogfood capabilities.** The runtime registers managed command execution, status and cancellation tools when the relevant host facilities exist; background notification consumption uses an Elm decision by default. [Runtime wiring](apps/vscode/src/sdk/vscode-runtime-builder.ts), [job manager](apps/vscode/src/sdk/command-job-manager.ts), [notification coordinator](apps/vscode/src/sdk/background-notify-coordinator.ts). | Structured command joining is dogfood-enabled. Durable lifecycle state has a host persistence boundary; a queued write is not a durable commit. Universal crash recovery, containment and exactly-once delivery are not established. [Persistence boundary](apps/vscode/src/sdk/durable-job-lifecycle-store.ts). |
| Functional policy kernels | **Integrated at selected boundaries.** The repository contains [six Elm kernel projects](apps/vscode/elm/), including completion, background notification and task-work-ledger logic. Completion authority is initialized at [extension activation](apps/vscode/src/extension.ts). | Not all Elm modules have the same authority or activation policy. TypeScript remains the runtime/effect interpreter; the whole runtime has not been replaced by Elm. |
| Formal verification (VTK) | **Executable development tooling and a packaging gate.** [Dafny models, correspondence drivers and mutants](tools/formal-verification/verification/) are checked by the [qualification entrypoint](tools/formal-verification/qualify.sh). The [canonical dogfood builder](scripts/build_dogfood_vsix_lib.py) runs mandatory adversarial VTK qualification and validates its receipt before packaging. | Proofs cover selected models and stated domains; production correspondence and finite tests are separate evidence. Not every model in the repository is necessarily included in the canonical gate. Whole-agent correctness and all live compositions are not proved. |
| Evidence-driven completion / Verified Execution | **Implemented, scoped dogfood activation.** The task work ledger has a host-owned qualification mechanism and a [bundled verification pack](apps/vscode/src/sdk/task-work-ledger/verification-packs/clinemm.verification-pack.json) containing `repository-hygiene` and `extension-typecheck`. The [activation policy](apps/vscode/src/sdk/task-work-ledger/activation-policy.ts) and [feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts) govern reachability and requirements. | The ledger, mandatory executable qualification, check selection and model semantic attestation are distinct decisions. The latter is not a profile default. Arbitrary project-specific verification and a universal catalogue of trusted check providers are **not implemented as a generally available product capability**. A check passing does not prove that the entire requested task is correct. |
| Host security | **Integrated at supported boundaries.** [Command approval](apps/vscode/src/sdk/sdk-tool-policies.ts), [editor destination policy](apps/vscode/src/sdk/editor-auto-approval-policy.ts) and [sandbox selection](apps/vscode/src/sdk/sandbox-policy.ts) are implemented. The VS Code sandbox selector defaults to Seatbelt on macOS, with an explicit opt-out. | Seatbelt is macOS-only; non-macOS hosts default to classic execution through this selector. Equivalent Linux/Windows isolation is **not implemented in this path**. Do not equate approval checks or process supervision with complete isolation of every tool, MCP server or host effect. |
| Provider abstraction | **Implemented.** The inherited [provider factory](sdk/packages/llms/src/providers.ts) and [OpenAI-compatible registration](sdk/packages/llms/src/providers/builtins-runtime.ts) support multiple provider configurations and operator-controlled endpoints. | Provider-specific protocol, tool support, reasoning and model behavior still differ. Uniform model behavior or qualification across all providers is not claimed. |
| Diagnostics and evaluation | **Implemented instrumentation; selected dogfood defaults.** The [feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts) enables HEP compaction/TWL allocation shadows and provider-request **summary** capture by default in dogfood; [activation code](apps/vscode/src/extension.ts) wires the profiles. [Incident export](apps/vscode/src/sdk/automatic-incident-export.ts) and evaluation scripts are present. | HEP shadows observe; they do not enforce policy. Effective HEP policy decisions and agent-authored policy admission are not enabled by either profile by default. Full provider capture requires explicit selection and may retain sensitive contents. No general efficiency or token-saving claim is made. |
| Semantic code intelligence | **Dogfood, reduced scope.** The [runtime builder](apps/vscode/src/sdk/vscode-runtime-builder.ts) registers a read-only semantic navigation tool when enabled, supporting definitions and references through editor providers. | Stable profile default is off; hover is refused. The built-in TS/JS provider witness (S08) is explicitly recorded as not executed in the [feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts). End-to-end live qualification and measured economics are not established. |

### Experimentation and feature defaults

The [typed dogfood feature registry](apps/vscode/src/sdk/dogfood-feature-profile.ts) distinguishes observational features from authority-bearing capabilities and explicit opt-ins. The [runtime activation code](apps/vscode/src/sdk/dogfood-feature-activation.ts) resolves the effective settings. An explicit operator override takes precedence where a feature exposes one. Profile selection does not bypass host authorization, applicability checks or independently required consent.

The canonical engineering surface is VS Code / VSCodium. Inherited CLI, desktop and other SDK/host surfaces should not be assumed to provide equivalent Cline-- features or qualification.

## Architecture in brief

The following is a conceptual view of the direction of the project, not a complete runtime call graph.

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

Cline-- retains Cline's TypeScript SDK and IDE foundation. It adds focused policy kernels, production-seam tests, diagnostic capture and engineering tooling where they address demonstrated problems.

Elm is used for selected deterministic runtime decisions. Dafny and its supporting verification toolchain are development/build-time tools, not runtime dependencies. The canonical dogfood VSIX builder additionally requires its VTK qualification stage to pass.

## Engineering discipline

We call our evidence-driven engineering workflow the **Factory**.

A change should start with an observed problem or an explicit requirement, identify the production boundary responsible for it, and produce executable evidence appropriate to the claim. Where possible we reproduce a failure, isolate its cause, demonstrate that a bounded repair removes it, and test that unrelated behavior is preserved.

Formal proofs, finite differential tests, synthetic fixtures and live observations have different meanings. We preserve those distinctions, bind qualification to source and artifact identity, and do not treat source-only qualification as a substitute for live validation.

The purpose of the Factory is practical: faster learning, fewer regressions and fewer unsupported claims.

## Current status

Cline-- is under active development. Our principal dogfood surface is the VS Code / VSCodium extension. Some changes are production-integrated; others remain experimental, source-qualified only, or gated pending live qualification.

This project does **not** claim that the entire coding agent is formally verified or that all supported models, hosts and upstream application surfaces have been qualified. Report reproducible failures rather than relying on an assumption of correctness.

## Build a local dogfood extension

Use the repository's pinned development toolchain and build prerequisites. From a clean checkout, the canonical dogfood builder is:

```bash
python3 scripts/build-dogfood-vsix.py
```

The canonical builder runs the source-delivery checks and mandatory VTK qualification in the packaging worktree before publishing an artifact. Its qualification stage uses the pinned Nix environment and validates the gate receipt. A failed gate does not publish a VSIX. The builder reports the source commit, version, artifact path, byte size and SHA-256. Install the resulting VSIX into a dedicated test profile to evaluate it without replacing your daily editor configuration. A successful build establishes its configured gates on that source subject, not a passing live dogfood campaign.

This is a local development workflow, not an instruction to install upstream Cline from its marketplace listing.

## Explore the repository

- [SDK architecture](sdk/ARCHITECTURE.md) — the inherited runtime foundation.
- [Task lifecycle and completion authority](docs/architecture/task-lifecycle/README.md) — source-bound audit charts and transition ownership.
- [Elm architecture and evidence](docs/architecture/elm/) — policy migration and qualification work.
- [Formal verification](tools/formal-verification/README.md) — development-time verification tooling and its scope.
- [Factory tooling](factory/README.md) — reproducible baseline and evidence tooling.
- [Provider configuration](docs/provider-config/) — provider documentation, including OpenAI-compatible endpoints.
- [Canonical dogfood builder](scripts/build-dogfood-vsix.py) — source-bound VSIX packaging.

Inherited documentation may describe upstream behavior. Check the fork's current source and qualification evidence when exact behavior matters.

## Upstream and license

Cline-- is an independent fork of [Cline](https://github.com/cline/cline), and we are grateful to the original project and its contributors.

This repository is licensed under [Apache License 2.0](LICENSE). Cline-- is not an official release of upstream Cline.
