# ACT-CLINEMM-ALM-05-C1 — IMMUTABLE EVIDENCE MANIFEST

ACT: ACT-CLINEMM-ALM-05-C1-REFUSAL-TRUST-BOUNDARY-REPAIR-AND-EXECUTABLE-CLOSURE-01
Date: 2026-12-31

## Artifact roster (this directory)

| Path | Role |
| --- | --- |
| `TERMINAL-REPORT.md` | compact C1 terminal report (identities, dispositions, evidence, limitations) |
| `MANIFEST.md` | this manifest |
| `SHA256SUMS` | non-self-referential digest list (19 entries: every file here except itself) |
| `w2/run-mutants.sh` | C1-local renewal of the original 14-mutant roster (writes only here) |
| `w2/mutant-results.txt` | 14/14 intended kills, per-mutant hash + diagnostic, RESTORE_OK |
| `w2/mutants/M01.dfy` .. `M14.dfy` | the 14 isolated mutant copies (exactly one source mutation each) |
| `w3/W3-correspondence-and-gates.md` | Q01–Q17 + named-subkey dispositions, gates, corpus readback |
| `w3-d-arm-rows.txt` | 13 fresh D-arm oracle rows |

## Load-bearing source identities (QUALIFYING = `d1a54cc1a`)

| File | sha256 |
| --- | --- |
| `sdk/packages/agents/src/alm05.policy-refusal.test.ts` | `1255b76e284286828e5884ebf6ea07c91493c9de97fe90bbfdf256cdcff20396` |
| `sdk/packages/shared/src/agents/types.ts` | `07d0cf42f2f949c7e68ad91abfa127c8770f3ec6f3f3e4e48150e7de73c60e82` |
| `sdk/packages/shared/src/llms/tools.ts` | `9acb9962d02ccd2d64dd5fce8967f2c8769fc71816e681d7cd3b9dcd15593952` |
| `apps/vscode/webview-ui/src/components/chat/chat-view/utils/messageUtils.ts` | `3d3e249f8a98c00a8bfcb5cb1830821c4598b7e0507a9bfeefb2508ba30eedf4` |
| `apps/vscode/src/sdk/message-translator.ts` | `651370f73706e98007ff1b4df146e9cddcb8b867debbc4c679aad7a464232c7f` |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.dfy` | `4a63b5c18a1a510790db92eb66f86da293f13e9756ff3e3b3e9050322b64eade` |
| `tools/formal-verification/verification/alm05.typed-policy-refusal.oracle.dfy` | `fe8e8fd4c8ff61ec115a51959493fc3239bbddb77aea2857c236f578caceeba1` |

Repaired test blob: `26a9128baaa405e49c3b6b9adc8bbabafdf8a931` (was the reviewer's
broken `d1b7964af3f98f283780649033f4b8fd49427a37`, 8018 bytes).

## Frozen corpus (unchanged)

`.factory/evidence/ACT-CLINEMM-AA-05-34-TASK-ADMISSION-AND-PREREQUISITE-FRICTION-REDUCTION-01/w0/workload-ledger.json`
sha256 `bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`,
196249 bytes, 108 occurrences — MATCH. `CORPUS_DELTA = NONE`.

## Verification of this manifest

`shasum -a 256 -c SHA256SUMS` from this directory verifies every entry (OK).
`SHA256SUMS` does not list itself (non-self-referential) and is verified against
the committed Git blobs of the seal commit.
