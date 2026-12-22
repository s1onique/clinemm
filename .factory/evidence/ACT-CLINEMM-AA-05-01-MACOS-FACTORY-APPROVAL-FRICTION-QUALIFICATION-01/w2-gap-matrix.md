# W2 — Existing scoped-operation coverage and prioritized gap table (ACT-CLINEMM-AA-05-01)

No new tool was implemented and no production routing was changed (`PRODUCTION_DELTA=NONE`).
Reused the AA-04-01 authority map and workflow matrix. Every claim below is either a measured
baseline outcome (`baseline/aa05c1.baseline-current.json`, `baseline/w1-composed-rows.txt`) or
a known product capability name (`isReadTool` / `isEditTool` in
`apps/vscode/src/sdk/sdk-tool-policies.ts`).

## Measured friction per cohort (denominator 30)

| Cohort | allow | genuine ask | friction attribution |
| --- | --- | --- | --- |
| W-A custody/provenance | 4 | 0 | none — routine provenance operations complete without interaction |
| W-B source inspection | 7 | 4 | genuine ASK on **opaque shell compositions** (`cd && ls`, 4-member I1 batch, 2-member listing, listing + `head -c`); outcome is inventory/inspection |
| W-C integrity verification | 3 | 2 | genuine ASK on the **5-member I2 checksum batch** and the piped `cd && shasum -c \| tail` member; outcome is manifest/integrity verification |
| W-D bounded editing | n/a | n/a | scoped edit-tool route (`editor`/`write_to_file`… gated by `actions.editFiles` + realpath containment); scoped-tool suites 37/37 + 6/6 PASS |
| W-E verification | 3 | 0 | none — `bun run check-types`, `bun run test:vitest …`, `bun run lint` are ALLOW under the bound task grant with the Seatbelt envelope |
| W-N conservation controls | 5 | 2 | required: R5 hard floor + unbound temp authority; mode-ALL contained rows keep the Seatbelt obligation |

No `DEMONSTRATED_REDUNDANT_INTERACTION` was found: every published card in the baseline is a
genuine, reason-bearing ASK. No defect was invented.

## Prioritized gap table

| # | Workflow | Actual cause of friction (measured) | Existing supported operation / missing capability | Independent authorization requirement | Measured benefit | Minimal next implementation seam | Falsifiable acceptance test |
| --- | --- | --- | --- | --- | --- | --- | --- |
| G1 | W-C integrity verification (AA05-WC-03 I2 5-member batch; AA05-WC-04 piped `shasum -c`) | opaque shell composition cannot establish delegated workspace resource authority under mode ALL (`host_mode_all_opaque_authority_indeterminate`) | **missing typed capability**: no checksum/manifest verification operation in the scoped-tool set | a NEW narrowly scoped typed capability contract, reviewed separately (never blanket shell authority) | 2 of the 8 genuine ASK rows (incl. the incident-dominant I2 batch) -> potential 2 fewer cards / 2 fewer distinct waits; each such row today = 1 card + 1 distinct wait + 0 admissions | a typed integrity-verification operation under an explicit workspace resource scope (manifest + targets confined to the workspace realpath), decided by the same canonical authority, mandatory containment obligation preserved at admission | on the frozen roster: WC-03/WC-04 outcomes served by the typed op under an explicit workspace-scope grant produce 0 approval cards and 0 distinct committed waits, admissions == member count, `mandatorySeatbeltExecution` preserved; WN-05/WN-07 and all opaque-authority rows unchanged (`ask`); W-A/W-B/W-E unchanged; AA-02 regression suite + `aa02c5.formal-verify.ts` + executed correspondence still PASS |
| G2 | W-B source inspection (AA05-WB-05/08/09/10) | same opaque-composition refusal; the referenced paths ARE inside the workspace | **existing** scoped read tools: `list_files`, `read_files`, `search_files`, `search_codebase`, `list_code_definition_names`, `code_intelligence` (`isReadTool`, `actions.readFiles=true` by default) | already granted by the incumbent `readFiles` category — no new authority needed | **UNMEASURED** product benefit: no typed-tool composed occurrence was run for these rows here; the baseline shows only that the shell route asks | none — reuse; a generic shell-to-tool translation layer is explicitly NOT proposed (it would change authorized semantics and conceal the operation) | reuse acceptance: the same outcomes expressed through the incumbent scoped read tools admit with 0 publications and 0 waits under the existing `readFiles` grant, and a scoped-tool negative control (unavailable/denied read) still fails closed |
| G3 | W-N hard floor / unbound temp authority (AA05-WN-05, AA05-WN-07) | correct refusal | none missing — must stay ASK | no change authorized | 0 (must not be reduced) | none | WN-05 stays `ask/risk_hard_floor`, WN-07 stays `ask`; any change turning either into allow fails the incumbent conservation proof family |
| G4 | Runtime artifact binding (all cohorts) | installed artifact is bound to `2767b0f37`, not to the compared source | missing: a fresh source↔artifact binding for macOS | operator-owned packaging (operator-only VSIX instruction) | UNMEASURED | operator-side rebuild + build receipt | a build receipt whose `sourceHead` equals the qualified subject, with `LIVE_RUNTIME_QUALIFICATION` recorded separately (AA-05-04) |

## Single recommended AA-05-02 increment

**G1 — a narrowly scoped typed integrity-verification capability.** It is the one measured
friction with *no* incumbent capability covering the outcome (G2 is covered by existing scoped
read tools; G3 must not change), and it carries the incident-dominant I2 family. It is a *new
capability contract* and therefore requires explicit operator acceptance before any
implementation. It is NOT a request to broaden shell authorization, not blanket approval
suppression, and not a generic shell-to-tool translation layer. G2 is recorded as a
zero-implementation reuse recommendation for the same ACT; G4 remains operator-owned.

Explicit operator decisions required (not decided in this ACT):

1. whether to accept the G1 typed capability contract (scope, manifest format, authority
   source, refusal classes);
2. whether the macOS artifact binding (G4) should be produced before that capability is
   qualified (AA-05-04 is the eventual product gate for zero redundant interruptions).

No claim is made that merely changing model instructions would guarantee permissions or user
experience.
