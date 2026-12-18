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

## What we are building

| Area | Direction |
| --- | --- |
| Execution authority | Explicit ownership of decisions, state transitions and side effects; fail-closed behavior at qualified policy boundaries. |
| Task lifecycle | Coherent progress and terminal state across active turns, interruptions, background jobs and recovery. |
| Functional policy kernels | Selected decision logic moved into small, deterministic Elm modules, with explicit boundaries to the TypeScript runtime. |
| Formal verification | Dafny contracts, adversarial checks and executable correspondence between selected formal models and production implementations. |
| Evidence-driven completion | Completion admission informed by execution and verification state; source-bound qualification of supported evidence and obligations. |
| Host security | Explicit approval and containment policies for commands, tools and workspace effects. |
| Model-independent operation | Provider abstraction, OpenAI-compatible endpoints and practical evaluation of local and remote models. |
| Observability and efficiency | Causal traces, diagnostics and measured experiments in context management, tool use and model behavior. |

These are active engineering tracks, not a claim that every property is already guaranteed across every runtime, model or host.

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

Elm is used for selected deterministic runtime decisions. Dafny and its supporting verification toolchain are development-time tools, not runtime dependencies.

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

The builder reports the source commit, version, artifact path, byte size and SHA-256. Install the resulting VSIX into a dedicated test profile to evaluate it without replacing your daily editor configuration.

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
