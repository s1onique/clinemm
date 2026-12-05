# ACT-CLINEMM-SOURCE-QUALIFICATION-CLOSURE-01

```text
STATUS:   CLOSED
VERDICT:  SOURCE_AND_PACKAGING_QUALIFICATION_RESTORED
ENTRY:    832855cc51770cac7c71351b92d0f274f2aaaf59 (tree 07074d15eacce79a3d1adbca659dd216ec23ff5d)
DELIVERED:8a197853c62dc2a3380d3d6a3132874dfcdc3fa1 (tree 127f4edb1ade920f28d5941075bac5f6bfa24fde)
SCOPE:    W1 bounded typing correction of the two ABOC-01 test files;
          W2 retirement of the delivery-path typecheck bypass and the
          SOURCE_QUALIFIED binding; W3 executable qualification and the
          bounded commit; W4 canonical dogfood packaging and delivery.
```

## A. Root cause of the recurring qualification gap

The gap was NOT that the canonical gate was missing — it existed. It was that
the dogfood delivery path carried a documented **bypass** of it, so source
that failed mandatory static qualification could still reach an artifact and be
described as source-qualified.

`run_canonical_build` (scripts/build_dogfood_vsix_lib.py) branched on
`skip_typecheck` (DOGFOOD-VSIX-QUALIFICATION01, CORRECTION03): with the flag
set, the build ran only `bun run protos` + `bun run build:webview` +
`bun esbuild.mjs --production`, so the canonical static gates **never ran**.
`esbuild` does not typecheck. The CORRECTION03 rationale (a then-known
pre-existing baseline of host `tsc` errors, bounded-isolated via the targeted
`check-types:c2-5-c4` / `check-types:c2-4-c-bridge` / `check-types:c2-4-d-hub`
scripts) no longer holds: the canonical host typecheck is green.

Three further facts completed the picture:

1. The **seven reported diagnostics were real and owned by the two ABOC-01
   test files** — six `TS7006` (the untyped `setTurnPhase` fixture callback
   parameters) and one `TS2345` (the containment harness `commit` parameter
   typed `string` instead of the canonical `TurnPhase`). A focused suite
   green therefore did **not** mean the source was statically qualified.
2. The **previous qualification used incomplete coverage**: the ABOC-01
   suites passed and the delivery path's typecheck was skipped, so the
   canonical host typecheck — which reports those very diagnostics — was never
   executed against the delivered source.
3. The **source identity differed** from the delivered one: the qualification
   ran against a working tree, while the artifact was produced in a detached
   worktree at HEAD with the gate bypassed, so nothing bound the qualification
   claim to the delivered bytes.

## B. The correction

### W1 — bounded typing correction

| Diagnostic | Owning boundary | Correction |
|---|---|---|
| 6 × `TS7006` (both files) | `setTurnPhase?: (phase: TurnPhase, anchorTs?: number, writerId?: TurnStateWriterId) => void` — apps/vscode/src/sdk/sdk-session-event-coordinator.ts:247 | the fixture callback parameters are typed from that authoritative production signature (`TurnPhase` from `@shared/ExtensionMessage`, `TurnStateWriterId` from `@shared/turn-state-writer-provenance`) |
| `TS2345` (containment harness) | `tracker.setWithWriter(phase, …)` takes the canonical `TurnPhase` | the harness `commit` parameter is typed `TurnPhase` instead of `string` |

Callback arguments, writer identity, phase anchors, fixture behavior and every
assertion are preserved. The now-redundant `as never` casts on the writer
identity were dropped because the identity is genuinely typed. No `any`, no
double casts, no diagnostic suppression, no compiler-configuration weakening,
no production runtime behavior change, no adversarial witness removed, no
unrelated refactoring.

### W2 — the qualification gap is closed at its root cause

* **The bypass is retired.** `run_canonical_build` now always runs the
  repository's OWN existing command `bun run vscode:prepublish`
  (apps/vscode), which already composes every required check in order:

  | # | Requirement | Command inside `vscode:prepublish` |
  |---|---|---|
  | 1 | generated-source preparation | `bun run sync-parser-helper`, `bun run protos` |
  | 2 | canonical lint incl. protobuf lint | `bun run lint`, `bun run lint:proto` |
  | 3 | host TypeScript | `bunx tsc --noEmit` |
  | 4 | compatibility TypeScript | `bun run check-types:compat` |
  | 5 | webview TypeScript | `webview-ui` `bunx tsc --noEmit` |

  The CLI fails closed (exit 2) if `--skip-typecheck` is passed.

* **The artifact carries its own qualification.** `build-provenance.json` now
  records `sourceQualification: "SOURCE_QUALIFIED"`,
  `sourceQualificationGate`, `sourceQualificationChecks` and `sourceTree`, so a
  source-qualified artifact is distinguishable from an unqualified one without
  consulting an external report.

* **The dispositions are distinguished** as properties of a delivery, reusing
  the existing terminal-disposition vocabulary:

  | Disposition | Meaning |
  |---|---|
  | `BEHAVIOR_QUALIFIED` | the behavioural witnesses passed (focused suites) |
  | `SOURCE_QUALIFIED` | the canonical static gates passed on the delivered source |
  | `ARTIFACT_QUALIFIED` | an artifact exists whose bytes are bound to that source by identity and digest |
  | `LIVE_QUALIFIED` | the artifact was exercised live |

  **Focused test success alone is `BEHAVIOR_QUALIFIED` and never authorizes
  `SOURCE_QUALIFIED`.** `SOURCE_QUALIFIED` is a precondition of
  `ARTIFACT_QUALIFIED`.

* **The binding is recorded through the EXISTING Factory completion
  mechanism** — ledger decision
  `FWL-SOURCE-QUALIFICATION-CANONICAL-GATE-BINDING` (`leamas ledger decision
  add`). No new validation framework, evidence recorder, ledger or
  orchestration subsystem was built, and no vocabulary registry was
  introduced. The earlier fail-fast packaging improvement (lint relocated
  before check-types in the apps/vscode `package` script) is preserved.

## C. Executable qualification (W3)

| Gate | Result |
|---|---|
| `bun x vitest run --config vitest.config.ts` — abort-origin boundary-classification + containment-authorization + export-boundary-carry (apps/vscode) | **exit 0**, 3 files / 14 tests passed |
| `bun x vitest run --config vitest.config.ts` — turn-abort-origin-classification.boundary01 + sdk-abort-cause-origin-retention.correlation01 (sdk/packages/core) | **exit 0**, 2 files / 3 tests passed |
| containment conservation suites (cfpr01, cfpr01-correction01) | pass |
| `bun run lint` (apps/vscode; biome + `lint:proto`) | **exit 0** (re-run on the committed tree: exit 0) |
| `bun run check-types` (apps/vscode; protos + host + compat + webview tsc) | **exit 0**, zero diagnostics (re-run on the committed tree: exit 0) |
| `python3 scripts/tests/test_build_dogfood_vsix.py` | failure set byte-identical to the pre-change baseline (diffed) |

`bun run build:sdk` was the required generated-source preparation: the three
residual `TS2305` diagnostics on `@cline/core` were a **stale compiled `dist`**,
not a source defect, and cleared by the rebuild.

`premature-handoff-containment-failure01.phcf01` reports 3 failures. They are
**pre-existing and not ACT-owned** — reproduced identically (3 failed | 7
passed) on the stashed pristine tree; that file belongs to
ACT-CLINEMM-P0-PREMATURE-HANDOFF-CONTAINMENT-FAILURE01's domain, and this ACT
touched no containment runtime.

## D. Artifact delivery (W4)

| Fact | Value |
|---|---|
| Packaging | canonical dogfood packaging from the committed exact HEAD, **PASS** (`python3 scripts/build-dogfood-vsix.py --repo . --output-dir dist/dogfood --force`, exit 0) |
| Source HEAD | `8a197853c62dc2a3380d3d6a3132874dfcdc3fa1` |
| Source tree | `127f4edb1ade920f28d5941075bac5f6bfa24fde` |
| Artifact version | `4.1.26-8a197853c` (source version `4.1.26`) |
| Artifact path | `dist/dogfood/clinemm-4.1.26-8a197853c.vsix` |
| Byte size | 49,752,781 |
| SHA-256 | `6f69a3d5bf48e5cb16eb6b59ac3d1e62ec9ea7ba7bb84a3049bd4532f1e797c0` |
| Installed version | `s1onique.clinemm@4.1.26-8a197853c` |
| Final working tree | **clean** (`git status --short` empty) |

No source edit was made inside the disposable packaging worktree.

Two environment boundaries were handled **without any source change**:

* the default VSCodium profile is not writable in this sandbox (`EPERM` on
  `~/.vscode-oss/extensions` and `~/Library/Application Support/VSCodium`), so
  the install used an isolated writable extensions dir with the same `codium`
  CLI; the default profile still lists the previous
  `s1onique.clinemm@4.1.26-b5bf8d34f`;
* the Elm kernel build needs a writable `ELM_HOME` (`$HOME/.elm` is not
  writable and Elm cannot reach `package.elm-lang.org` through the intercepted
  TLS), so the pre-existing `/tmp/elm-home-clinemm` copy was supplied through
  the environment variable the tracked `build-elm.sh` already honors.

## E. Terminal disposition

**`SOURCE_AND_PACKAGING_QUALIFICATION_RESTORED`**

The delivered artifact is `ARTIFACT_QUALIFIED` (its bytes are bound to the
source by identity and digest, and its own provenance states
`SOURCE_QUALIFIED`). `LIVE_QUALIFIED` is **not** claimed — no live witness was
executed by this ACT.
