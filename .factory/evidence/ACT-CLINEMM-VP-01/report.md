# ACT-CLINEMM-VP-01 — Declarative Verification Packs and Catalog Generalization

**Disposition: D2 — `VERIFICATION_PACK_EXTRACTION_PARTIAL`**

## What was established

The project-specific trusted executable predicate catalog was extracted out of
TypeScript into a **declarative, strictly validated Verification Pack** consumed
by a **project-independent catalog resolver**, with the two existing ClineMM
predicates migrated **without changing their meaning or authority identities**.

| Responsibility | Before | After |
| --- | --- | --- |
| Predicate definitions (argv, cwd, deadline, oracle, policy closure, subject scope, applicability markers, assurance) | hardcoded TS literal inside `local-qualification-selection.ts` | `verification-packs/clinemm.verification-pack.json` (bundled data) |
| Trusted definition validation | implicit (it compiled) | `validateVerificationPack` / `resolveVerificationCatalog` in `verification-pack.ts`, strict and nested |
| Identity closure / ordering / selection | `TWL_LOCAL_QUALIFICATION_CATALOG` literal | compatibility adapter over the validated pack; single authoritative definition |
| Runtime identity → executable | direct `resolveBunExecutable()` call | pack names `runtime: "bun"`; host resolves it (`resolveVerificationRuntime`) |
| Authorization, execution, evidence, settlement, completion | unchanged | unchanged |

`HARDCODED_PROJECT_DEFINITION_DUPLICATION = 0`: the literal was removed, and a
permanent witness asserts its absence from the production module.

## Legacy conservation (measured, not asserted)

An ENTRY-vs-CURRENT identity probe drove the **real production declaration path**
(`resolveLocalQualificationActivation`) over identical fixture workspaces — once
on the ENTRY tree materialised from `git archive HEAD`, once on the modified tree.
The two outputs are **byte-identical** for every observed field:

- `repository-hygiene` → `sha256:44b2e681980508a76bcafb642eae6053c6c24dab2de55dce0e4e8cbcbbec62d0`
- `extension-typecheck` → `sha256:aa7f47459a7f1ab05bd51d0201cb42fa37d8eb3d935bad9ee7cd031990b8fcc8`

…together with the authorized oracle identities, the complete authorized policy
closure (both webview leaf projects included), `argv`, `cwdRelative`,
`executionDeadlineMs`, `relevantPaths`, required assurance, catalog order, the
dogfood/stable defaults, the legacy singular and plural selections, the opt-out
and the malformed classifications.

## Executed witnesses

`apps/vscode/src/sdk/__tests__/task-work-ledger.vp01.verification-packs.test.ts`
— **27 tests, 0 failures**: V01, V02, V03, V04, V05, V06, V07, V08, V09, V10,
A01, A02.

Canonical gate: `cd apps/vscode && bun run check-types` → **exit 0**.
Build integration: the pack is consumed through a normal module import
(`resolveJsonModule: true`, `moduleResolution: Bundler`), so it is bundled with
the extension and is **not** read from the engineering source tree at runtime.
No VSIX was packaged and no extension was installed.

## What is NOT established (the exact residual)

1. **W6.3 — project independence is not yet proven executably.** No second
   declarative pack over a disposable non-ClineMM git repository was driven
   through real product admission, command execution, receipt binding, Elm
   settlement, task qualification and completion authority. The resolver is
   project-independent by construction and by test (a `control-pack` with
   non-ClineMM paths validates), but construction is not the journey the ACT
   requires.
2. **W6.4** alternate-pack failure/recovery was therefore not executed.
3. **A03–A06** adversarial controls (post-authorization policy weakening,
   committed-authority restoration, cross-predicate receipt substitution,
   mandatory-set conservation under unavailability) were not executed; A01/A02
   were.
4. The incumbent dogfood journeys
   (`task-work-ledger.dev02c03.ordinary-completion.test.ts`,
   `task-work-ledger.dev02c04c5.single-session-failure-recovery.test.ts`) were
   not re-executed against the migrated catalog in this session.

## Retained trust limitations

- VP-01 conserves the incumbent trusted-host model. It does not make a host
  running agent-modifiable extension implementation intrinsically tamper-proof.
- External pack trust, operator authorization storage, signing, revocation and
  workspace-local pack activation are **not** implemented. Workspace manifests at
  `.clinemm/verification.json`, `.clinemm/verification-packs/` and
  `verification-packs/` grant no authority (witnessed by V10/A01).
- Schema validity establishes neither trust nor oracle adequacy.

## Requirements for VP-02

- A trusted fixture pack over a non-ClineMM repository completing the real
  ordinary product journey (two independently discriminable predicates, two
  genuine bound receipts, two verified/currently-applicable settlements, task
  qualification satisfied, completion authorized), plus its failure/recovery
  variant.
- The A03–A06 authority controls against that pack.
- Re-execution of the incumbent ClineMM journeys through the migrated catalog.
