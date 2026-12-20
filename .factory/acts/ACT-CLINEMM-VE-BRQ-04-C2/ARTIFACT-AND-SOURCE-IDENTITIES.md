# ACT-CLINEMM-VE-BRQ-04-C2 — compiled artifact and source identities

## Compiled Elm kernel artifact (gitignored, rebuilt from committed source via scripts/build-elm.sh)

| Field | Value |
| --- | --- |
| Path | `apps/vscode/elm/task-work-ledger/vendor/task-work-ledger.js` |
| Size (bytes) | 256124 |
| SHA-256 | `79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf` |
| Build input digest | `sha256:04bf014f598370af95afd4125be1a84c6fbb03a4cccdcc113bda7667a8401b5f` |
| Artifact digest (build record) | `sha256:79e2529c7e7def8160a84cf65e819a0c300a72c6e9cbe7bf50374f1f8c7b14cf` |
| Compiler identity | `elm 0.19.2 sha256:3e65ac3e2817b89530775fc6664bc20fd7e7c5cd041bbb09eba5722a1037dc8b` |
| Protocol compatibility | `clinemm.task-work-ledger.protocol.v2` |
| Build command | `scripts/build-elm.sh` (`elm make src/Main.elm --output=vendor/task-work-ledger.js`) |
| Build record | `vendor/task-work-ledger.js.build.json` (materialInputs bound to committed `src/*.elm`) |

Material source input digests recorded by the build (from the build record):

- `src/Codec.elm` — `sha256:b26ea13916bb...` (full digest in `vendor/task-work-ledger.js.build.json`)
- `src/Domain.elm` — `sha256:7bd687437ed0...`
- `src/Main.elm` — `sha256:4f1954dc35ba...`
- `src/Transition.elm` — `sha256:97299c1cfa45...`

## Capability probe output (actual, from `.factory/acts/.../first-admission-receipt.json`)

```json
["host_verification", "executable_verification", "semantic_attestation", "baseline_relative_admission"]
```

The `baseline_relative_admission` capability is declared by `Codec.admissionVocabulary`, which is derived from the compiled inbound decoder: it round-trips one `admit_relative_obligation` JSON operation through the real `decoder` and reports the capability ONLY when it yields `AdmitRelativeObligation` carrying a `BaselineRelativeCriterion` item.

## Frozen formal and decision sources (verified byte-exact, unchanged)

| Path | SHA-256 |
| --- | --- |
| `tools/formal-verification/verification/brq02.baseline-relative-qualification.dfy` | `7ae0539e52e68c453c89c118adbea8c32d5bc7cb0e75687a8e0a0b616a98a1c8` |
| `tools/formal-verification/verification/brq02.execution-harness.dfy` | `f6b06482bf7b331bb5d90afe060776a21405a050e42f1df15c73415f6bed04a5` |
| `apps/vscode/src/sdk/task-work-ledger/baseline-relative-decision.ts` | `cc4496babf2824dafa4e1b2a2c53982b6b318a2f67a34cd8ba03f963d3a2367e` |
| `tools/formal-verification/verification/brq02.formal-verify.ts` | `d3ed6960fe0a7e69c991309487832dba78cfea97e0cb3ca00eb3396b6a721507` |
| `tools/formal-verification/verification/brq04a.correspondence.ts` | `1b10d05e78976c2837000ec36de881f8bbfa3e9757ffaf08bc036198c28cac9f` |
