# AAR-01 W1a — RED reproduction attempt (NOT_REPRODUCED / already covered)

Evidence class: **REAL_PRODUCTION_SEAM / SYNTHETIC_REAL**. Not LIVE.

## Probe design

`probe/aar01.seam-probe.ts` drives the REAL production seam:

```
buildPathAuthorityEvidence(...)                       (host path authority)
  -> getCommandHostAuthorization("run_commands", ...)  (canonical auth)
  -> resolveSessionHostAuthorization(base, "all")      (task-scoped ALL)
  -> applySeatbeltAuthorityEnvelope(auth, "seatbelt-experimental")   [probe #2]
  -> MvdanShHelper.invoke(commands)                    (real V2 parser helper)
  -> evaluateCommandToolApprovalWithPlan(...)          (canonical policy + R5/V2)
```

Workspace: a throw-away inert fixture created under
`apps/vscode/.factory/tmp/aar01-probe-*` (files: `package.json`,
`apps/cli/package.json`, `apps/vscode/package.json`, `.factory/manifest.md`),
removed in `afterAll`. Harmless fixtures only; no sensitive data, no external
paths, no network, no SSH, no credential access.

Run command (observed exit 0, 4 tests):

```
cd apps/vscode && ~/.bun/bin/bunx vitest run --config vitest.config.ts \
  src/sdk/aar01.seam-probe.scratch.test.ts
```

## Probe #1 / #2 — observed decisions (exact rows)

Under task-scoped ALL, WITHOUT and WITH the dogfood Seatbelt envelope
(`mandatorySeatbelt: true` on the authorization), the observed rows were:

| Shape | decision | source | refusalClasses |
| --- | --- | --- | --- |
| `git rev-parse HEAD && git status --short` | allow | `risk_v2_structured_promotion` | – |
| `git status --short && git rev-parse HEAD && git branch --show-current` | allow | `risk_v2_structured_promotion` | – |
| `ls apps/cli && ls apps/vscode` | allow | `risk_v2_structured_promotion` | – |
| `ls apps/cli \| head -5` | allow | `risk_v2_structured_promotion` | – |
| `head -40 package.json && ls apps/cli` | allow | `risk_v2_structured_promotion` | – |
| `pwd && git rev-parse --show-toplevel` | allow | `risk_v2_structured_promotion` | – |
| `git rev-parse HEAD; git status --short` | allow | `risk_v2_structured_promotion` | – |
| `wc -l package.json && head -20 package.json` | allow | `risk_v2_structured_promotion` | – |
| `find apps/cli -name '*.ts' && ls apps/vscode` | allow | `risk_v2_structured_promotion` | – |
| `ls -la && git log --oneline -5` | allow | `risk_v2_structured_promotion` | – |
| `cat package.json \| head -20` | allow | `risk_v2_structured_promotion` | – |
| `ls apps/cli apps/vscode` | allow | `host_mode_all_seatbelt_required` | – |
| `git diff --stat && git status --short` | allow | `risk_v2_structured_promotion` | – |
| `head -20 package.json \| tail -5` | allow | `risk_v2_structured_promotion` | – |
| `bun --version && ls apps/cli` | allow | `risk_v2_structured_promotion` | – |
| `cd <abs-workspace> && ls apps/cli` | allow | `risk_v2_structured_promotion` | – |
| `cd <abs-workspace>/apps/cli && ls package.json` | allow | `risk_v2_structured_promotion` | – |
| `git status --short \|\| echo none` | allow | `risk_v2_structured_promotion` | – |
| `ls apps/cli > /dev/null && git rev-parse HEAD` | ask | `host_mode_all_opaque_authority_indeterminate` | `composition-leaf-refusal` |
| `ls apps/cli > /dev/null` | ask | `host_mode_all_opaque_authority_indeterminate` | `composition-leaf-refusal` |
| `ls apps/cli 2>&1 \| head -5` | ask | `host_mode_all_opaque_authority_indeterminate` | `composition-leaf-refusal` |
| `(cd apps/cli && ls package.json)` | ask | `host_mode_all_opaque_authority_indeterminate` | `path-authority-unbound`, `composition-leaf-refusal` |
| `cd <abs-workspace>/apps/cli ; ls package.json` | ask | `host_mode_all_opaque_authority_indeterminate` | `cwd-composition-ineligible` |
| `ls apps/cli; ls apps/vscode` | ask | `host_mode_all_opaque_authority_indeterminate` | `path-authority-unbound` |

All ALLOW rows observed `mandatorySeatbeltExecution: true` under the dogfood
envelope and `false` without it (configuration-consistent, obligation conserved).
Array-form equivalents (`{command:"ls",args:["apps/cli"]}` etc.) are
`allow` / `host_mode_safe_only_rule`.

## Binding diagnosis (decisive)

1. **The historically avoidable opaque-composition class under task ALL is
   already auto-approved** by AA-02-C3 (`command-risk.ts` `modeAllOpaqueAuthority`
   → `risk_v2_structured_promotion`), and the executor-side containment
   obligation is conserved (`sdk-tool-policies.ts:828`
   `mandatorySeatbeltExecution: hostAuthorization.mandatorySeatbelt === true`).
   Observed: every composition without an additional effect promotes —
   `&&`, `|`, `;`, `||`, absolute `cd &&`, `find`, `head`/`tail`/`cat`.

2. **Each residual ASK has a genuinely non-neutral premise**, not opacity alone:
   - `> /dev/null` and `2>&1` — a redirect leaf (`composition-leaf-refusal`);
   - `( ... )` — a subshell (a state-isolation boundary the Wave-1 model does
     not model);
   - `cd <abs> ;` — a `;`-sequence cwd transition (`cwd-composition-ineligible`;
     cwd propagation is only defined along the `&&` success edge);
   - `ls apps/cli; ls apps/vscode` — `path-authority-unbound`. Probe #3
     discriminated this: the canonical evidence builder received the one
     opaque string and extracted the operand `apps/cli;` (semicolon attached,
     `realpath-failed-enoent`), while the structured leaf operand is
     `apps/cli`, so the operand-identity binding cannot be satisfied. That is
     a host evidence-operand handoff limitation, and the ACT's own boundary
     keeps `path-authority-unbound` under ordinary policy — it is the required
     consent class (`composition-reformulation.ts` lines 30-38).

3. **The AA-05-15 reformulation path** delivers prose guidance WITHOUT an
   approval card exactly for the `AVOIDABLE_REFUSAL_CLASSES`
   (`composition-leaf-refusal`, `cwd-composition-ineligible`). That matches the
   live host refusals observed in this session (`../admission.md`).

## RED verdict

**NOT_REPRODUCED / already covered.** No candidate was found in which the
opacity admission gap is the SOLE avoidable cause of a pending approval while
the subject independently carries affirmative host-owned authority. The ACT's
own stop condition applies:

> "If the selected family is already auto-approved through actual V2 or
> fulfilled by an existing equivalent bounded route, document that; select
> another evidenced candidate once. ... If no independently authorized
> recoverable opacity-only gap exists, record NOT_REPRODUCED / already covered
> and stop implementation (D2 or D3 as applicable)."

Consequence: no operator switch (e.g. `CLINEMM_AA_RECOVERY_MODE`), no predicate
change at the promotion/composition seam, no ablation/restore, no W1 panel and
no W2 paired measurement were authored. Default behaviour is unchanged by
construction — zero production bytes were touched.
