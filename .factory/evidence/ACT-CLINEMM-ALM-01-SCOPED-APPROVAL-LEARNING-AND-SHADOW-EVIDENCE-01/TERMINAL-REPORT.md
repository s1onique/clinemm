# ACT-CLINEMM-ALM-01 — TERMINAL REPORT

Short ID: ALM-01
Date: 2026-12-29
Authorization: GO — implementation-first, explicitly opt-in learning mode for command approval.

## Terminal decision

**D2 — ALM01_BOUNDED_ADMISSION_EVIDENCE_OR_QUALIFICATION_RESIDUAL.**

Not D1. D1 requires, at minimum, *one causal real ASK suppression with independently authorized
execution and a measured objective-complete approval-card reduction*. No suppression was produced,
because the W2 admission seam was never implemented. Per the ACT's own rule — "D2 if real eligible
suppression not achieved; do not deliver Learn UI only as recovery" — this session must report D2,
not D1. The delivered W1 consent mode is real, reachable and tested, but **it currently changes no
decision**: on its own it can only ever *observe*, and no observer was built either.

## Exact remaining failure

| Work item | State | Exact residual |
| --- | --- | --- |
| `alm-consent-ownership` (W1) | checkpointed, **not attested** | Consent lifecycle GREEN (22/22) + discriminating generation-fence ablation with byte-identical restore (commit `e893701a6`); **baseline RED now present** (commit `ab6b69b92`, `alm01.baseline-red.test.ts`) — real seam, inert, genuine discretionary ALL-mode ASK `host_mode_all_opaque_authority_indeterminate` with a published approval card and `approved === false`, green on committed bytes. **Still missing:** the ungranted-authority ASK, the R5 never-auto-approve ASK and an explicit DENY control; a second ablation on the pre-arm refusal site. |
| `alm-admission` (W2) | never started | No `LEARN_ADMITTED` disposition, no typed selector/binding, no shadow-verdict retention, no real seam coverage from request → host policy → shadow verdict → disposition → admission guard → prepare/start → result, no at-most-once receiving guard. |
| `alm-evidence` (W3) | never started | No occurrence record reservation, no incident-dump rows, no completion-footer "Approval learning telemetry" section. |
| `alm-measured-panel` (W4) | never started | No P01–P04 / N01–N07 paired counters; no approval-card reduction measurement. |
| `alm-formal` (W5) | never started | No additive ALM Dafny contract (L1–L10), no `dafny verify`/`audit`/`run` receipts, no M01–M12 mutants. |
| `alm-correspondence` (W5) | never started | No frozen manifest, no strict comparator, no E/V/T roster, no sensitivity controls or guard ablations. |
| `alm-seal` (W6) | never started | No focused incumbent test roster, no full `apps/vscode check-types` with proto regeneration, no committed gates, no SHA256SUMS seal over a full evidence set. |
| `repository-hygiene` | **VERIFIED (host)** | `bun factory/scripts/check-repository-hygiene.ts` exit 0: "repository-root hygiene gate PASS: 30422 tracked paths, 0 ephemeral root fixtures, 0 non-portable tracked paths (committed tree blobs=30421, tree entries=35044)". Host receipt `executable-evidence:cmd_my8ru14z1u8i8sj6`. |
| `extension-typecheck` | **VERIFIED (host)** | Canonical `bun run check-types` in `apps/vscode` exit 0 (proto regeneration of 25 proto files + `bunx tsc --noEmit` + `check-types:compat` + `check-types:webview`) on clean committed subject `241866fca`. Host receipt `executable-evidence:cmd_my8ryefq0yvzntbq`. **The first run FAILED and forced a real repair** — see below. |

## The typecheck gate found a real defect in the W1 delivery (repaired)

The first canonical `bun run check-types` run **failed (exit 2)** on the committed W1 subject, and the
failure was caused by this ACT's own type widening — not by pre-existing drift:

```
src/sdk/__tests__/fixtures/aa01-c3-c3-c2-host-response-seam.ts(427,4): error TS2322:
  Type 'SessionAutoApprovalOverride' is not assignable to type '"none" | "all"'.
    Type '"all-learn"' is not assignable to type '"none" | "all"'.
  (the same TS2322 repeats at 437,4 and 1028,46)
```

The shared AA-01-C3 seam fixture re-declared the override vocabulary locally (`"none" | "all"` in its
authority-write observer, its `setOverride` wrapper, its `driveSessionAutoApprovalOverride` drive
helper, `SdkController.prototype.setSessionAutoApprovalOverride` proxy signature and its
`boundOverride()` reader). Widening the store's type therefore broke three assignments in that
fixture. Repaired in commit `241866fca` by making the fixture use the single authoritative
`SessionAutoApprovalOverride` type (11 insertions / 11 deletions, one file, no behaviour change —
types only), then `bun run check-types` was re-run on the clean committed subject and exited 0, and
`repository-hygiene` was re-verified on the same clean tree.

This is recorded because it is the ACT's own thesis in miniature: a partial type widening silently
narrowed downstream, and only the full canonical gate (not a partial `tsc`) exposed it.


## Why the branch was not forced

The decisive incumbent fact discovered in this session (recorded in `w1/red-green-ablation.md`)
narrows the positive candidate space sharply. Under host mode `"all"`,
`sdk/packages/core/src/runtime/command-policy/command-policy.ts` returns ALLOW for both
`host_mode_all` and `host_mode_all_seatbelt_required`. The only *discretionary* ASK sources reachable
under mode ALL are:

- `host_mode_all_opaque_authority_indeterminate` (opaque shell composition), and
- `host_mode_all_argv_projection_indeterminate` (non-token-faithful argv projection).

Every other ASK under mode ALL arrives from the step-2 host-evidence gates
(`host_workspace_realpath_authority`, `host_mktemp_shell_resolution_unbound`,
`host_mktemp_temp_authority_unbound`, `host_mktemp_executable_identity_unbound`), i.e. from
*unestablished resource authority*. The ALM-01 decision table refuses those a Learn admission
("foreign/unbound resource requiring grant … no suppression"), so they cannot be used as the positive
candidate. Admitting the two opaque/argv-projection classes would require an **independent**
demonstration that the exact subject is admissible under operator-granted scope plus a mandatory
enforcement obligation on a supported receiving route — and that composition is exactly the W2 design
work that was not reached. The tempting shortcut ("flip `approved=true`") is explicitly forbidden by
the ACT and was not taken.

## What IS durably retained

| Artifact | Content |
| --- | --- |
| `w0/admission.md` | Admission facts, preparation-vs-admission drift check, preserved stashes/worktrees, frozen AA-05-34 ledger digests (`bfe3fb99…` observed on both blobs, denominator 108), toolchain availability, hook-PATH finding, honesty notes on the composed-shell refusal. |
| `w1/red-green-ablation.md` | W1 production delta, GREEN receipt (22/22 on the committed subject), the one-site generation-fence ablation receipt (2 failed \| 20 passed → byte-identical restore → 22 passed), the honest residuals, and the incumbent ASK-source inventory carried into W2. |
| `TERMINAL-REPORT.md` | This report. |
| `SHA256SUMS` | Non-self-referential digests of the three files above. |

## Committed source identity

- Admitted subject: `c36b6cab845e8775f67912e499dfb5f40d30684f` (branch `main`), clean tree.
- W1 implementation commit: `e893701a6a9651eeeafe6a65b1234bb9bafc23df`,
  tree `a1fd3e7bf1451b00e6ec4e15afd5650910f45d78`. Normal hooks ran (gitleaks, lint-staged, biome);
  no `--no-verify`, no secret-scanner exception.
- Evidence-only commit: recorded in the ledger checkpoint for `alm-consent-ownership`; the evidence
  directory carries no product code.

## Axis-by-axis statement (as required by the ACT)

| Axis | Status |
| --- | --- |
| SOURCE_QUALIFICATION | **PARTIAL (source-qualified for W1 only)** — W1 implementation committed and green on the committed subject; `repository-hygiene` and full canonical `apps/vscode check-types` (proto regen + all legs) both exit 0 and host-verified on clean committed subject `241866fca`, after the typecheck forced a real repair of the shared seam fixture. **Not** a D1 qualification: W2–W5 do not exist, and `verify:sdk-artifact-freshness` was not run. |
| PAIRED_EFFECTIVENESS | **NOT_MEASURED** — no Enforce/Learn pair captured. |
| LIVE | **NO** — no live model/billing calls made. |
| MODEL_ADOPTION | **NONE** — no model or MCP content influenced any consent decision; consent is operator-only and the store refuses the pre-arm shape. |
| OS_STARTS | **ZERO** — no command was executed through the learning path (the path does not exist yet). |
| CONTAINMENT | **UNCHANGED** — no sandbox/Seatbelt behaviour was modified; `mandatorySeatbeltExecution` and R5 were not touched. |
| WAIT_REDUCTION | **NOT_OBSERVED** — no timing measured. |
| INSTALLED_ARTIFACT | **NONE** — no VSIX built, installed, launched or pushed (operator builds/installs manually). |

## Reopen condition

Reopen at W2 (`alm-admission`) against the committed W1 consent interface. The next actor should:

1. normalise the two discretionary ALL-mode ASK classes above into the ALM-01 decision table and
   decide, with evidence, whether either has an *independent* authorized resource/effect envelope
   plus a mandatory Seatbelt-backed receiving route;
2. implement the one bounded `LEARN_ADMITTED` disposition at the narrow final host decision boundary
   (before coordinator reformulation and UI publication), carrying the shadow verdict unchanged;
3. if no positive candidate can be admitted without widening an existing grant, **preserve the RED
   and stop that branch with a precise blocker** rather than delivering a cosmetic mode.

## Freeze statement

AA-05-34 workload-ledger denominator **108** unchanged; both frozen blobs still hash to
`bfe3fb9929478514a4e54635ed19d6373d0b4250518e4da55214521a6d477fad`. AA-05-33 prefix 103 untouched.
AAR-02 remains deferred (not relabelled completed). No corpus rows appended. No historical verdict
reconstructed. ACE/AAR repairs and all prior evidence/model bytes unchanged. Existing formal/model
and sealed-evidence delta: **NONE** (no additive ALM contract was authored). Production delta bounded
to the W1 learning-consent lifecycle, its operator ingress, the UI opt-in and one new test file.
Architecture unchanged. No VSIX/install/push. No automatic successor.

